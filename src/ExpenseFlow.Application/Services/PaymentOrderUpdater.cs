using System.Globalization;

namespace ExpenseFlow.Application.Services;

/// <summary>
/// Asks the bank what happened to an order and writes the answer down. Used both by a person who waits for the answer and by the
/// background check, so an order is finished even if the accountant closes the browser. It checks no rights: that is up to the caller.
/// </summary>
public sealed class PaymentOrderUpdater(IAppDbContext db, IBankGateway bank, IAuditLog audit, TimeProvider time)
{
    /// <summary>The bank had this long to take the order. Without its answer nobody has got the link, so nothing can be paid.</summary>
    private static readonly TimeSpan TimeToTakeOrder = TimeSpan.FromMinutes(2);

    /// <summary>An order with everything its methods need.</summary>
    public static IQueryable<PaymentOrder> Whole(IQueryable<PaymentOrder> orders) => orders
        .Include(o => o.RequestedBy)
        .Include(o => o.Transfers).ThenInclude(t => t.Expense).ThenInclude(e => e.Transfers);

    public async Task<BankContact> AskAsync(PaymentOrder order, CancellationToken ct)
    {
        if (!order.IsOpen || order.Channel != PaymentChannel.Bank)
        {
            return BankContact.Answered;
        }

        if (order.BankPaymentId is not { } bankPaymentId)
        {
            // The server stopped between saving the order and handing it over
            if (LtTime.UtcNow(time) - order.RequestedAt > TimeToTakeOrder)
            {
                order.Cancel(LtTime.UtcNow(time));
                await SaveAsync();
            }

            return BankContact.Answered;
        }

        IReadOnlyList<TransferAnswer> answers;
        try
        {
            answers = await bank.AskAsync(bankPaymentId, ct);
        }
        catch (BankUnavailableException)
        {
            return BankContact.Silent;
        }
        catch (BankPaymentUnknownException)
        {
            return BankContact.Unknown;
        }

        WritePaid(order.Apply(answers, LtTime.UtcNow(time)));
        await SaveAsync();
        return BankContact.Answered;
    }

    /// <summary>Every open order, one after another; one that breaks does not stop the others.</summary>
    public async Task AskAboutAllAsync(CancellationToken ct)
    {
        var ids = await db.PaymentOrders
            .Where(o => o.Channel == PaymentChannel.Bank && (o.Status == PaymentOrderStatus.Waiting || o.Status == PaymentOrderStatus.Processing))
            .Select(o => o.Id)
            .ToListAsync(ct);
        foreach (var id in ids)
        {
            db.ChangeTracker.Clear();
            await AskAsync(await Whole(db.PaymentOrders).FirstAsync(o => o.Id == id, ct), ct);
        }
    }

    public void WritePaid(IEnumerable<Expense> paid)
    {
        foreach (var expense in paid)
        {
            audit.Add(AuditActions.ExpensePaid, nameof(Expense), expense.Id.ToString(CultureInfo.InvariantCulture),
                new("{0} → {1} through the bank, payment no. {2}", ExpenseStatus.Approved, ExpenseStatus.Paid, expense.PaymentReference!));
        }
    }

    /// <summary>
    /// No CancellationToken on purpose: once the bank has said something, a closed browser tab must not stop us from writing it down.
    /// If another request has written the same answer a moment earlier, there is nothing left to do.
    /// </summary>
    public async Task SaveAsync()
    {
        try
        {
            await db.SaveChangesAsync(CancellationToken.None);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
        }
    }
}
