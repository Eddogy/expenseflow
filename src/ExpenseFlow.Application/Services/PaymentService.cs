namespace ExpenseFlow.Application.Services;

public interface IPaymentService
{
    Task<IReadOnlyList<PaymentItem>> GetApprovedAsync(CancellationToken ct);
    Task MarkPaidAsync(int expenseId, PaymentRequest request, CancellationToken ct);
    Task SendBackAsync(int expenseId, RejectRequest request, CancellationToken ct);
}

/// <summary>Expenses waiting for payment, and marking one as paid by hand. Paying through the bank is in <see cref="PaymentOrderService"/>.</summary>
public sealed class PaymentService(
    IAppDbContext db,
    ICurrentUser currentUser,
    PayerRules payers,
    IAuditLog audit,
    TimeProvider time,
    ExpenseWarningCalculator warnings) : IPaymentService
{
    public async Task<IReadOnlyList<PaymentItem>> GetApprovedAsync(CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var me = payer.Employee;

        var allRows = await db.Expenses.AsNoTracking()
            .Where(e => e.Status == ExpenseStatus.Approved && e.TransferSentAt == null) // those already in an order are shown with it
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.ExpenseDate,
                e.EmployeeId,
                EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                e.Employee.Iban,
                AuthorUserId = e.Employee.IdentityUserId,
                VendorName = ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode),
                ProjectCode = e.Project.Code,
                e.Amount,
                e.VendorId,
                e.ProjectId,
                e.ReceiptNumber,
                e.Category,
                e.DocumentType,
                e.VatAmount,
                e.BuyerNamed,
                VatRegistered = e.Vendor == null ? null : e.Vendor.VatRegistered,
                e.Status,
                LastRefusal = e.Transfers
                    .Where(t => t.Status == BankTransferStatus.Rejected)
                    .OrderByDescending(t => t.AnsweredAt)
                    .Select(t => t.RejectReason)
                    .FirstOrDefault(),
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
                    ok = await payers.MayPayAsync(payer, row.AuthorUserId, ct);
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
                r.Amount, r.ReceiptNumber, r.Category, r.DocumentType, r.Status, r.VatAmount, r.BuyerNamed, r.VatRegistered))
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
                // Four eyes: never the author, and the approver only when it is the director. And the money needs somewhere to go
                CanPay: r.Iban.Length > 0 && me.Id != r.EmployeeId && (payer.PaysAccountant || me.Id != r.LastApproval?.ApproverId),
                warningMap.TryGetValue(r.Id, out var list) ? list : [],
                r.LastRefusal is null ? null : Texts.Get(r.LastRefusal),
                r.RowVersion))
            .ToList();
    }

    public async Task MarkPaidAsync(int expenseId, PaymentRequest request, CancellationToken ct)
    {
        var payer = await payers.RequireAsync(ct);
        var me = payer.Employee;

        // Approvals are needed for the rule "whoever approved does not pay"
        var expense = await db.Expenses
            .Include(e => e.Approvals)
            .Include(e => e.Employee)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Expense not found.");
        db.UseClientRowVersion(expense, request.RowVersion); // somebody else may have changed it in the meantime

        await payers.EnsureMayPayAsync(payer, expense, ct);

        expense.MarkPaid(me.Id, request.PaymentReference, LtTime.UtcNow(time), payer.PaysAccountant);
        audit.Add(AuditActions.ExpensePaid, nameof(Expense), expense.Id.ToString(),
            new("{0} → {1}, payment no. {2}", ExpenseStatus.Approved, ExpenseStatus.Paid, expense.PaymentReference!));
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    /// <summary>Only the accountant: the director approves the accountant's expense personally and rejects it there.</summary>
    public async Task SendBackAsync(int expenseId, RejectRequest request, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        var expense = await db.Expenses
            .Include(e => e.Approvals)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Expense not found.");
        db.UseClientRowVersion(expense, request.RowVersion);

        var before = expense.Status;
        expense.SendBack(me.Id, request.Comment, LtTime.UtcNow(time));
        audit.Add(AuditActions.ExpenseSentBack, nameof(Expense), expense.Id.ToString(), new("{0} → {1}", before, expense.Status));
        await db.SaveWithConcurrencyCheckAsync(ct);
    }
}
