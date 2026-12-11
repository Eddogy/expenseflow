namespace ExpenseFlow.Application.Services;

public interface IApprovalService
{
    Task<IReadOnlyList<ApprovalQueueItem>> GetQueueAsync(CancellationToken ct);
    Task ApproveAsync(int expenseId, ApproveRequest request, CancellationToken ct);
    Task RejectAsync(int expenseId, RejectRequest request, CancellationToken ct);
}

/// <summary>
/// Vadovo tvirtinimas. Servisas tikrina teises ir įrašo, o pačios taisyklės – Expense.Approve / Reject.
/// </summary>
public sealed class ApprovalService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IAuditLog audit,
    TimeProvider time,
    ExpenseWarningCalculator warnings) : IApprovalService
{
    /// <summary>Tvirtinimo eilė: pateiktos pavaldinių išlaidos ir darbuotojų be aktyvaus vadovo, seniausios pirma.</summary>
    public async Task<IReadOnlyList<ApprovalQueueItem>> GetQueueAsync(CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Vadovas);

        var rows = await db.Expenses.AsNoTracking()
            .Where(e => e.Status == ExpenseStatus.Pateikta)
            .ApprovableBy(me.Id)
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.ExpenseDate,
                e.EmployeeId,
                EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                VendorName = e.Vendor.Name,
                ProjectCode = e.Project.Code,
                e.Category,
                e.Amount,
                ReceiptCount = e.Receipts.Count(),
                e.VendorId,
                e.ProjectId,
                e.ReceiptNumber,
                e.DocumentType,
                e.Status,
                e.RowVersion,
            })
            .ToListAsync(ct);

        var subjects = rows
            .Select(r => new WarningSubject(r.Id, r.EmployeeId, r.VendorId, r.ProjectId, r.ExpenseDate,
                r.Amount, r.ReceiptNumber, r.Category, r.DocumentType, r.Status))
            .ToList();
        var warningMap = await warnings.ForReviewersAsync(subjects, ct);

        return rows
            .Select(r => new ApprovalQueueItem(
                r.Id, r.ExpenseDate, r.EmployeeId, r.EmployeeName, r.VendorName, r.ProjectCode,
                r.Category, r.Amount, r.ReceiptCount,
                warningMap.TryGetValue(r.Id, out var list) ? list : [],
                r.RowVersion))
            .ToList();
    }

    public async Task ApproveAsync(int expenseId, ApproveRequest request, CancellationToken ct)
    {
        var (expense, me) = await LoadForDecisionAsync(expenseId, ct);
        db.UseClientRowVersion(expense, request.RowVersion); // sprendžiama dėl tos versijos, kurią vadovas matė (R17)

        expense.Approve(me.Id, request.Comment, LtTime.UtcNow(time));
        audit.Add(AuditActions.ExpenseApproved, nameof(Expense), expense.Id.ToString(), "Pateikta → Patvirtinta");
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    public async Task RejectAsync(int expenseId, RejectRequest request, CancellationToken ct)
    {
        var (expense, me) = await LoadForDecisionAsync(expenseId, ct);

        db.UseClientRowVersion(expense, request.RowVersion); // R17
        expense.Reject(me.Id, request.Comment, LtTime.UtcNow(time));
        audit.Add(AuditActions.ExpenseRejected, nameof(Expense), expense.Id.ToString(), "Pateikta → Atmesta");
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    /// <summary>
    /// Užkrauna išlaidą su dokumentais (taisyklei „be dokumento netvirtinama“), tik jei vadovas ją gali tvirtinti;
    /// kitaip – 404.
    /// </summary>
    private async Task<(Expense Expense, CurrentEmployee Me)> LoadForDecisionAsync(int expenseId, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Vadovas);
        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .Include(e => e.Approvals)
            .ApprovableBy(me.Id)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Išlaida nerasta arba jos tvirtinti negalite.");
        return (expense, me);
    }
}
