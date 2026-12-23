using System.Globalization;
using System.Security.Cryptography;

namespace ExpenseFlow.Application.Services;

public interface IPaymentOrderService
{
    Task<PaymentDesk> GetDeskAsync(CancellationToken ct);
    Task<PaymentOrderDto> GetAsync(int id, CancellationToken ct);
    Task<PaymentOrderDto> StartAsync(StartPaymentRequest request, CancellationToken ct);
    Task<PaymentOrderDto> CheckAsync(int id, CancellationToken ct);
    Task<PaymentOrderDto> CancelAsync(int id, CancellationToken ct);
    Task<PaymentOrderDto> MarkPaidAsync(int id, CancellationToken ct);
    Task<FileDownload> GetFileAsync(int id, CancellationToken ct);
}

/// <summary>
/// Payment orders: several expenses, one confirmation in the bank. The result is always asked from the bank itself and never
/// believed from the address the browser comes back to, because anybody can type an address.
/// </summary>
public sealed class PaymentOrderService(
    IAppDbContext db,
    PayerRules payers,
    PaymentOrderUpdater updater,
    IBankGateway bank,
    IPaymentFile file,
    ICompanyService companies,
    TimeProvider time) : IPaymentOrderService
{
    // Checked here too, not only in the API: another caller may skip the request validation
    private const int MaxExpenses = 50;

    /// <summary>No look-alikes (O and 0, I and 1), so that a number can be read out loud.</summary>
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public async Task<PaymentDesk> GetDeskAsync(CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var open = await VisibleTo(payer).AsNoTracking()
            .Include(o => o.RequestedBy)
            .Include(o => o.Transfers).ThenInclude(t => t.Expense).ThenInclude(e => e.Vendor)
            .Where(o => o.Status == PaymentOrderStatus.Waiting || o.Status == PaymentOrderStatus.Processing)
            .OrderBy(o => o.RequestedAt)
            .ToListAsync(ct);
        var hasAccount = (await companies.CurrentAsync(ct)).HasAccount;
        return new PaymentDesk(hasAccount && bank.IsConnected, hasAccount && payer.IsAccountant, [.. open.Select(o => ToDto(o, payer))]);
    }

    public async Task<PaymentOrderDto> GetAsync(int id, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        return ToDto(await LoadAsync(id, payer, ct), payer);
    }

    /// <summary>
    /// All or nothing: if one expense cannot be paid, no order is made and nothing leaves. The order is saved first, because the
    /// unique index then stops a second accountant before the bank hears about it.
    /// </summary>
    public async Task<PaymentOrderDto> StartAsync(StartPaymentRequest request, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var company = await companies.CurrentAsync(ct);
        EnsureChannel(request.Channel, payer, company);
        var order = await SaveNewAsync(request, payer, ct);

        if (order.Channel == PaymentChannel.Bank)
        {
            await HandOverAsync(order, company);
        }

        db.ChangeTracker.Clear();
        return ToDto(await LoadAsync(order.Id, payer, ct), payer);
    }

    /// <summary>What does the bank say now? The page of the order asks this every few seconds while somebody is looking at it.</summary>
    public async Task<PaymentOrderDto> CheckAsync(int id, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var contact = await updater.AskAsync(await LoadAsync(id, payer, ct), ct);
        return await ReadAgainAsync(id, payer, contact, ct);
    }

    public async Task<PaymentOrderDto> CancelAsync(int id, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var order = await LoadAsync(id, payer, ct);
        EnsureMayDecide(order, payer);

        if (order is { Channel: PaymentChannel.Bank, BankPaymentId: { } bankPaymentId } && !await StopInBankAsync(bankPaymentId))
        {
            // Somebody confirmed it a moment ago: the bank is asked what came out of it
            return await ReadAgainAsync(id, payer, await updater.AskAsync(order, ct), ct);
        }

        order.Cancel(LtTime.UtcNow(time));
        await updater.SaveAsync();
        return await ReadAgainAsync(id, payer, BankContact.Answered, ct);
    }

    /// <summary>
    /// A person says that the money has left. Only for a file, or when the bank does not know the order: as long as the bank
    /// itself can answer, nobody has to be believed.
    /// </summary>
    public async Task<PaymentOrderDto> MarkPaidAsync(int id, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var order = await LoadAsync(id, payer, ct);
        EnsureMayDecide(order, payer);

        if (order.Channel == PaymentChannel.Bank && await updater.AskAsync(order, ct) != BankContact.Unknown)
        {
            throw new BusinessRuleException("The bank itself will say whether this order is paid.");
        }

        updater.WritePaid(order.MarkPaid(LtTime.UtcNow(time)));
        await updater.SaveAsync();
        return await ReadAgainAsync(id, payer, BankContact.Answered, ct);
    }

    /// <summary>The SEPA file. Only for the accountant, because it holds the full accounts of the employees.</summary>
    public async Task<FileDownload> GetFileAsync(int id, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var order = await LoadAsync(id, payer, ct);
        if (!payer.IsAccountant)
        {
            throw new ForbiddenException("You are not allowed to do this.");
        }

        // The file of a cancelled order could be paid by mistake while the expenses are already in another one
        if (order is not { Channel: PaymentChannel.File, IsOpen: true })
        {
            throw new BusinessRuleException("This order has no file to download.");
        }

        // Dated today: banks refuse a file with an old date, and it may be downloaded again a week later
        var content = file.Write(ToBankOrder(order, await companies.CurrentAsync(ct)), LtTime.ToLocal(LtTime.UtcNow(time)));
        return new FileDownload(new MemoryStream(content), file.ContentType, order.Number + file.FileExtension);
    }

    private void EnsureChannel(PaymentChannel channel, Payer payer, Company company)
    {
        if (!company.HasAccount || !(channel == PaymentChannel.Bank ? bank.IsConnected : payer.IsAccountant))
        {
            throw new BusinessRuleException("This way of paying is not set up.", "channel");
        }
    }

    private async Task<PaymentOrder> SaveNewAsync(StartPaymentRequest request, Payer payer, CancellationToken ct)
    {
        var versions = (request.Items ?? []).DistinctBy(i => i.ExpenseId).ToDictionary(i => i.ExpenseId, i => i.RowVersion);
        if (versions.Count is 0 or > MaxExpenses)
        {
            throw new BusinessRuleException(versions.Count == 0 ? "Select at least one expense." : "At most 50 expenses can be paid at once.", "items");
        }

        var expenses = await db.Expenses
            .Include(e => e.Approvals)
            .Include(e => e.Employee)
            .Include(e => e.Transfers)
            .Where(e => versions.Keys.Contains(e.Id))
            .OrderBy(e => e.Id)
            .ToListAsync(ct);
        if (expenses.Count != versions.Count)
        {
            throw new NotFoundException("Expense not found.");
        }

        var order = new PaymentOrder(NewNumber(), request.Channel, payer.Id, LtTime.UtcNow(time));
        foreach (var expense in expenses)
        {
            await payers.EnsureMayPayAsync(payer, expense, ct);
            if (expense.Employee.Iban.Length == 0)
            {
                throw new BusinessRuleException(new("{0} has no bank account in the system. The administrator adds it on the page of the person.", expense.Employee.FullName), "items");
            }

            db.UseClientRowVersion(expense, versions[expense.Id]);
            order.Add(expense, payer.PaysAccountant);
        }

        db.PaymentOrders.Add(order);
        try
        {
            await db.SaveWithConcurrencyCheckAsync(ct);
        }
        catch (DbUpdateException ex) when (ex is not DbUpdateConcurrencyException)
        {
            // Another accountant at the same moment: the unique index has let only their transfers in
            throw new ConflictException(Concurrency.Message);
        }

        return order;
    }

    /// <summary>
    /// No CancellationToken on purpose: the order is already saved, so it has to end either in the bank or cancelled.
    /// </summary>
    private async Task HandOverAsync(PaymentOrder order, Company company)
    {
        try
        {
            var taken = await bank.StartAsync(ToBankOrder(order, company), CancellationToken.None);
            order.TakenByBank(taken.Id, taken.ConfirmUrl);
            await db.SaveChangesAsync(CancellationToken.None);
        }
        catch (BankUnavailableException)
        {
            // Even if the bank has got the order, nobody has the link, so nobody can confirm it
            order.Cancel(LtTime.UtcNow(time));
            await db.SaveChangesAsync(CancellationToken.None);
            throw NotAnswering();
        }
    }

    /// <summary>False if it is too late. An order the bank does not know is stopped already.</summary>
    private async Task<bool> StopInBankAsync(string bankPaymentId)
    {
        try
        {
            return await bank.CancelAsync(bankPaymentId, CancellationToken.None);
        }
        catch (BankPaymentUnknownException)
        {
            return true;
        }
        catch (BankUnavailableException)
        {
            throw NotAnswering();
        }
    }

    private static UnavailableException NotAnswering() => new("The bank is not answering, so nothing has changed. Try again in a few minutes.");

    /// <summary>The accountant sees all orders, the director only their own.</summary>
    private IQueryable<PaymentOrder> VisibleTo(Payer payer) =>
        db.PaymentOrders.Where(o => payer.IsAccountant || o.RequestedById == payer.Id);

    private async Task<PaymentOrder> LoadAsync(int id, Payer payer, CancellationToken ct) =>
        await PaymentOrderUpdater.Whole(VisibleTo(payer))
            .Include(o => o.Transfers).ThenInclude(t => t.Expense).ThenInclude(e => e.Vendor)
            .FirstOrDefaultAsync(o => o.Id == id, ct)
        ?? throw new NotFoundException("Payment order not found.");

    private async Task<PaymentOrderDto> ReadAgainAsync(int id, Payer payer, BankContact contact, CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        return ToDto(await LoadAsync(id, payer, ct), payer) with { Contact = contact };
    }

    /// <summary>Whoever started it, or another accountant who gets no money from it.</summary>
    private static bool MayDecide(PaymentOrder order, Payer payer) =>
        order.IsOpen && (order.RequestedById == payer.Id || order.Transfers.All(t => t.Expense.EmployeeId != payer.Id));

    private static void EnsureMayDecide(PaymentOrder order, Payer payer)
    {
        if (!order.IsOpen)
        {
            throw new BusinessRuleException("This payment order is already finished.");
        }

        if (!MayDecide(order, payer))
        {
            throw new ForbiddenException("Your own expense is in this order, so another person has to decide.");
        }
    }

    private static BankOrder ToBankOrder(PaymentOrder order, Company payer) => new(order.Id, order.Number,
        new BankOrderPayer(payer.Name, payer.Iban, payer.Bic),
        [.. order.Transfers.OrderBy(t => t.ExpenseId).Select(t => new BankOrderLine(
            t.EndToEndId, t.BeneficiaryName, t.BeneficiaryIban, t.Amount, Texts.Get("Expense no. {0}", t.ExpenseId)))]);

    private static PaymentOrderDto ToDto(PaymentOrder order, Payer payer) => new(
        order.Id, order.Number, order.Channel, order.Status, order.RequestedAt, order.FinishedAt, order.RequestedBy.FullName,
        order.Transfers.Sum(t => t.Amount),
        order.Transfers.Where(t => t.Status == BankTransferStatus.Accepted).Sum(t => t.Amount),
        // Whoever confirms in the bank pays, so nobody else gets the link: they could be paying themselves
        order.IsOpen && order.RequestedById == payer.Id ? order.ConfirmUrl : null,
        MayDecide(order, payer),
        BankContact.Answered,
        [.. order.Transfers.OrderBy(t => t.BeneficiaryName, StringComparer.CurrentCulture).ThenBy(t => t.ExpenseId).Select(t => new PaymentOrderLine(
            t.ExpenseId, t.BeneficiaryName, payer.IsAccountant ? t.BeneficiaryIban : IbanMask.Mask(t.BeneficiaryIban), ExpenseTitle.Of(t.Expense.Vendor?.Name, t.Expense.Trip?.CountryCode),
            t.Amount, t.Status, t.Reference, t.RejectReason is { } reason ? Texts.Get(reason) : null))]);

    /// <summary>For example EF-20261223-K7P2QX. The random part keeps numbers apart when the database is created anew.</summary>
    private string NewNumber() =>
        $"EF-{LtTime.Today(time).ToString("yyyyMMdd", CultureInfo.InvariantCulture)}-{RandomNumberGenerator.GetString(Alphabet, 6)}";
}
