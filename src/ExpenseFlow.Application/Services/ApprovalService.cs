namespace ExpenseFlow.Application.Services;

public interface IApprovalService
{
    Task<IReadOnlyList<ApprovalQueueItem>> GetQueueAsync(CancellationToken ct);
    Task ApproveAsync(int expenseId, ApproveRequest request, CancellationToken ct);
    Task RejectAsync(int expenseId, RejectRequest request, CancellationToken ct);
    Task AskAsync(int expenseId, AskRequest request, CancellationToken ct);
}

/// <summary>
/// Approval by a manager. The service checks the rights and saves; the rules themselves are in Expense.Approve / Reject.
/// </summary>
public sealed class ApprovalService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IAuditLog audit,
    TimeProvider time,
    ExpenseWarningCalculator warnings) : IApprovalService
{
    /// <summary>The approval queue: submitted expenses of the team and of employees without an active manager, the oldest first.</summary>
    public async Task<IReadOnlyList<ApprovalQueueItem>> GetQueueAsync(CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Manager);

        var rows = await db.Expenses.AsNoTracking()
            .Where(e => e.Status == ExpenseStatus.Submitted)
            .ApprovableBy(me.Id)
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.ExpenseDate,
                e.EmployeeId,
                EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                VendorName = ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode),
                ProjectCode = e.Project.Code,
                e.Category,
                e.Amount,
                ReceiptCount = e.Receipts.Count(),
                e.VendorId,
                e.ProjectId,
                e.ReceiptNumber,
                e.DocumentType,
                e.VatAmount,
                e.BuyerNamed,
                VatRegistered = e.Vendor == null ? null : e.Vendor.VatRegistered,
                e.Status,
                e.CreatedAt,
                e.SubmittedAt,
                Reminded = e.Messages.Any(m => m.Kind == MessageKind.Reminder && m.SentAt >= e.SubmittedAt),
                WaitsForAnswer = e.QuestionAskedAt != null,
                Answer = e.QuestionAskedAt != null ? null : e.Messages.Where(m => m.Kind == MessageKind.Answer && m.SentAt >= e.SubmittedAt)
                    .OrderByDescending(m => m.SentAt).Select(m => m.Text).FirstOrDefault(),
                e.RowVersion,
            })
            .ToListAsync(ct);

        var subjects = rows
            .Select(r => new WarningSubject(r.Id, r.EmployeeId, r.VendorId, r.ProjectId, r.ExpenseDate,
                r.Amount, r.ReceiptNumber, r.Category, r.DocumentType, r.Status, r.VatAmount, r.BuyerNamed, r.VatRegistered))
            .ToList();
        var warningMap = await warnings.ForReviewersAsync(subjects, ct);

        return rows
            .Select(r => new ApprovalQueueItem(
                r.Id, r.ExpenseDate, r.EmployeeId, r.EmployeeName, r.VendorName, r.ProjectCode,
                r.Category, r.Amount, r.ReceiptCount,
                warningMap.TryGetValue(r.Id, out var list) ? list : [],
                r.SubmittedAt ?? r.CreatedAt,
                r.Reminded,
                r.WaitsForAnswer,
                r.Answer,
                r.RowVersion))
            .ToList();
    }

    public async Task ApproveAsync(int expenseId, ApproveRequest request, CancellationToken ct)
    {
        var (expense, me) = await LoadForDecisionAsync(expenseId, ct);
        db.UseClientRowVersion(expense, request.RowVersion); // the decision is about the version the manager saw

        expense.Approve(me.Id, request.Comment, LtTime.UtcNow(time));
        audit.Add(AuditActions.ExpenseApproved, nameof(Expense), expense.Id.ToString(), new("{0} → {1}", ExpenseStatus.Submitted, ExpenseStatus.Approved));
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    public async Task RejectAsync(int expenseId, RejectRequest request, CancellationToken ct)
    {
        var (expense, me) = await LoadForDecisionAsync(expenseId, ct);

        db.UseClientRowVersion(expense, request.RowVersion); // somebody else may have changed it in the meantime
        expense.Reject(me.Id, request.Comment, LtTime.UtcNow(time));
        audit.Add(AuditActions.ExpenseRejected, nameof(Expense), expense.Id.ToString(), new("{0} → {1}", ExpenseStatus.Submitted, ExpenseStatus.Rejected));
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    public async Task AskAsync(int expenseId, AskRequest request, CancellationToken ct)
    {
        var (expense, me) = await LoadForDecisionAsync(expenseId, ct);

        db.UseClientRowVersion(expense, request.RowVersion);
        expense.Ask(me.Id, request.Text, LtTime.UtcNow(time));
        audit.Add(AuditActions.QuestionAsked, nameof(Expense), expense.Id.ToString()); // the words stay with the expense
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    /// <summary>
    /// Loads the expense with its documents (for the rule "no document, no approval"), only if the manager may approve it;
    /// otherwise a 404.
    /// </summary>
    private async Task<(Expense Expense, CurrentEmployee Me)> LoadForDecisionAsync(int expenseId, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Manager);
        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .Include(e => e.Approvals)
            .ApprovableBy(me.Id)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("The expense was not found, or you may not approve it.");
        return (expense, me);
    }
}
