using System.Globalization;
using System.Security.Cryptography;

namespace ExpenseFlow.Application.Services;

public interface IPaymentService
{
    Task<IReadOnlyList<PaymentItem>> GetApprovedAsync(CancellationToken ct);
    Task MarkPaidAsync(int expenseId, PaymentRequest request, CancellationToken ct);
    Task<BatchPaymentResult> PayBatchAsync(BatchPaymentRequest request, CancellationToken ct);
}

/// <summary>Paying approved expenses. The accountant pays everyone, the director pays the accountant.</summary>
public sealed class PaymentService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IUserDirectory directory,
    IAuditLog audit,
    TimeProvider time,
    ExpenseWarningCalculator warnings,
    IBankGateway bank) : IPaymentService
{
    // Checked here too, not only in the API: another caller may skip the request validation
    private const int MaxBatch = 50;

    /// <summary>Who is paying: an accountant and/or the director (a manager without a manager of their own).</summary>
    private sealed record Payer(CurrentEmployee Employee, bool IsAccountant, bool IsDirector)
    {
        /// <summary>The director may pay what they approved, otherwise nobody could pay the accountant's expense.</summary>
        public bool PaysAccountant => IsDirector && !IsAccountant;
    }

    private async Task<Payer> RequirePayerAsync(CancellationToken ct)
    {
        // An ordinary manager gets 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant, AppRoles.Manager);
        var isAccountant = currentUser.IsInRole(AppRoles.Accountant);
        var isDirector = currentUser.IsInRole(AppRoles.Manager) &&
            await db.Employees.AnyAsync(e => e.Id == me.Id && e.ManagerId == null, ct);

        if (!isAccountant && !isDirector)
        {
            throw new ForbiddenException("You are not allowed to do this.");
        }

        return new Payer(me, isAccountant, isDirector);
    }

    /// <summary>The accountant may pay anyone's expense, the director only an accountant's.</summary>
    private async Task<bool> MayPayAsync(Payer payer, string? authorUserId, CancellationToken ct) =>
        payer.IsAccountant ||
        (payer.IsDirector && authorUserId is not null &&
         await directory.IsInRoleAsync(authorUserId, AppRoles.Accountant, ct));

    public async Task<IReadOnlyList<PaymentItem>> GetApprovedAsync(CancellationToken ct)
    {
        var payer = await RequirePayerAsync(ct);
        var me = payer.Employee;

        var allRows = await db.Expenses.AsNoTracking()
            .Where(e => e.Status == ExpenseStatus.Approved)
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.ExpenseDate,
                e.EmployeeId,
                EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                e.Employee.Iban,
                AuthorUserId = e.Employee.IdentityUserId,
                VendorName = e.Vendor.Name,
                ProjectCode = e.Project.Code,
                e.Amount,
                e.VendorId,
                e.ProjectId,
                e.ReceiptNumber,
                e.Category,
                e.DocumentType,
                e.Status,
                e.TransferSentAt,
                e.RowVersion,
                LastApproval = e.Approvals
                    .Where(a => a.Decision == ApprovalDecision.Approved)
                    .OrderByDescending(a => a.DecidedAt)
                    .Select(a => new
                    {
                        a.ApproverId,
                        ApproverName = a.Approver.FirstName + " " + a.Approver.LastName,
                        a.DecidedAt,
                    })
                    .FirstOrDefault(),
            })
            .ToListAsync(ct);

        // The director sees only accountants' expenses
        var rows = allRows;
        if (!payer.IsAccountant)
        {
            var allowed = new Dictionary<string, bool>();
            rows = [];
            foreach (var row in allRows)
            {
                var key = row.AuthorUserId ?? string.Empty;
                if (!allowed.TryGetValue(key, out var ok))
                {
                    ok = await MayPayAsync(payer, row.AuthorUserId, ct);
                    allowed[key] = ok;
                }

                if (ok)
                {
                    rows.Add(row);
                }
            }
        }

        var subjects = rows
            .Select(r => new WarningSubject(r.Id, r.EmployeeId, r.VendorId, r.ProjectId, r.ExpenseDate,
                r.Amount, r.ReceiptNumber, r.Category, r.DocumentType, r.Status))
            .ToList();
        var warningMap = await warnings.ForReviewersAsync(subjects, ct);

        return rows
            .Select(r => new PaymentItem(
                r.Id,
                r.ExpenseDate,
                r.EmployeeId,
                r.EmployeeName,
                // The director does not see the full IBAN
                payer.IsAccountant ? r.Iban : IbanMask.Mask(r.Iban),
                r.VendorName,
                r.ProjectCode,
                r.Amount,
                r.LastApproval?.ApproverName,
                r.LastApproval?.DecidedAt,
                // Four eyes: never the author, and the approver only when it is the director
                CanPay: me.Id != r.EmployeeId && (payer.PaysAccountant || me.Id != r.LastApproval?.ApproverId),
                warningMap.TryGetValue(r.Id, out var list) ? list : [],
                r.TransferSentAt,
                r.RowVersion))
            .ToList();
    }

    public async Task MarkPaidAsync(int expenseId, PaymentRequest request, CancellationToken ct)
    {
        var payer = await RequirePayerAsync(ct);
        var me = payer.Employee;

        // Approvals are needed for the rule "whoever approved does not pay"
        var expense = await db.Expenses
            .Include(e => e.Approvals)
            .Include(e => e.Employee)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Expense not found.");
        db.UseClientRowVersion(expense, request.RowVersion); // somebody else may have changed it in the meantime

        if (!await MayPayAsync(payer, expense.Employee.IdentityUserId, ct))
        {
            throw new ForbiddenException("You may not pay this expense.");
        }

        expense.MarkPaid(me.Id, request.PaymentReference, LtTime.UtcNow(time), payer.PaysAccountant);
        audit.Add(AuditActions.ExpensePaid, nameof(Expense), expense.Id.ToString(),
            new("{0} → {1}, payment no. {2}", ExpenseStatus.Approved, ExpenseStatus.Paid, expense.PaymentReference!));
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    /// <summary>
    /// Pays through the bank. Each expense is handled on its own, so one refusal does not stop the others.
    /// Order matters: check the rules, SAVE the transfer, send it, save the answer. If anything breaks after the save,
    /// the expense stays "in progress" and paying it again repeats the same transfer instead of making a second one.
    /// </summary>
    public async Task<BatchPaymentResult> PayBatchAsync(BatchPaymentRequest request, CancellationToken ct)
    {
        var payer = await RequirePayerAsync(ct);

        // The same expense listed twice is paid once
        var items = (request.Items ?? []).DistinctBy(i => i.ExpenseId).ToList();
        if (items.Count == 0)
        {
            throw new BusinessRuleException("Select at least one expense.", "items");
        }

        if (items.Count > MaxBatch)
        {
            throw new BusinessRuleException("At most 50 expenses can be paid at once.", "items");
        }

        var lines = new List<BatchPaymentLine>();
        var paidAmount = 0m;
        foreach (var item in items)
        {
            // A failed expense must not leak its unsaved changes into the next one
            db.ChangeTracker.Clear();
            try
            {
                var expense = await ReserveAsync(item, payer, ct);
                var line = await SendAsync(expense, expense.OpenTransfer!);
                lines.Add(line);
                paidAmount += line.Paid ? expense.Amount : 0m;
            }
            catch (Exception ex) when (ex is BusinessRuleException or ForbiddenException or NotFoundException or ConflictException)
            {
                lines.Add(new BatchPaymentLine(item.ExpenseId, false, null, ex.Message));
            }
        }

        db.ChangeTracker.Clear();
        var paidCount = lines.Count(l => l.Paid);
        return new BatchPaymentResult(paidCount, lines.Count - paidCount, paidAmount, lines);
    }

    /// <summary>Checks every rule and saves the transfer, so a second accountant is stopped before any money moves.</summary>
    private async Task<Expense> ReserveAsync(BatchPaymentItem item, Payer payer, CancellationToken ct)
    {
        var expense = await db.Expenses
            .Include(e => e.Approvals)
            .Include(e => e.Employee)
            .Include(e => e.Transfers)
            .FirstOrDefaultAsync(e => e.Id == item.ExpenseId, ct)
            ?? throw new NotFoundException("Expense not found.");

        if (!await MayPayAsync(payer, expense.Employee.IdentityUserId, ct))
        {
            throw new ForbiddenException("You may not pay this expense.");
        }

        // An earlier attempt got no answer: ask about that same transfer, never start another
        if (expense.OpenTransfer is not null)
        {
            expense.EnsureCanBePaidBy(payer.Employee.Id, payer.PaysAccountant);
            return expense;
        }

        db.UseClientRowVersion(expense, item.RowVersion);
        expense.StartTransfer(NewEndToEndId(expense.Id), payer.Employee.Id, LtTime.UtcNow(time), payer.PaysAccountant);
        try
        {
            await db.SaveWithConcurrencyCheckAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Same moment, another accountant: the unique index let only their transfer in
            if (await db.BankTransfers.AnyAsync(t => t.ExpenseId == expense.Id && t.Status != BankTransferStatus.Rejected, ct))
            {
                throw new ConflictException(Concurrency.Message);
            }

            throw;
        }

        return expense;
    }

    /// <summary>
    /// Sends the saved transfer and records the answer. No CancellationToken on purpose: once the order is out,
    /// a closed browser tab must not stop us from writing down what the bank said.
    /// </summary>
    private async Task<BatchPaymentLine> SendAsync(Expense expense, BankTransfer transfer)
    {
        TransferAnswer answer;
        try
        {
            answer = await bank.SendAsync(new TransferOrder(
                transfer.BeneficiaryName, transfer.BeneficiaryIban, transfer.Amount,
                $"ExpenseFlow, expense {expense.Id}", transfer.EndToEndId), CancellationToken.None);
        }
        catch (BankUnavailableException)
        {
            return new BatchPaymentLine(expense.Id, false, null,
                Texts.Get("The bank did not answer. Try again later: the same payment will be checked, and it will not be paid twice."));
        }

        if (!answer.Accepted)
        {
            var reason = answer.RejectReason ?? "The bank refused the payment.";
            expense.RejectTransfer(reason, LtTime.UtcNow(time));
            await db.SaveWithConcurrencyCheckAsync(CancellationToken.None);
            return new BatchPaymentLine(expense.Id, false, null, Texts.Get(reason));
        }

        expense.ConfirmTransfer(answer.Reference!, LtTime.UtcNow(time));
        audit.Add(AuditActions.ExpensePaid, nameof(Expense), expense.Id.ToString(CultureInfo.InvariantCulture),
            new("{0} → {1} through the bank, payment no. {2}", ExpenseStatus.Approved, ExpenseStatus.Paid, answer.Reference!));
        await db.SaveWithConcurrencyCheckAsync(CancellationToken.None);
        return new BatchPaymentLine(expense.Id, true, answer.Reference, null);
    }

    /// <summary>For example EF-14-7KQ2M9XB. The random part keeps numbers apart when the database is created anew.</summary>
    private static string NewEndToEndId(int expenseId) =>
        $"EF-{expenseId}-{RandomNumberGenerator.GetString("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 8)}";
}
