namespace ExpenseFlow.Application.Services;

/// <summary>The expense service.</summary>
public interface IExpenseService
{
    Task<ExpensePage> ListMineAsync(ExpenseFilter filter, CancellationToken ct);
    Task<ExpenseDetailsDto> GetAsync(int id, CancellationToken ct);
    Task<ExpenseDetailsDto> CreateAsync(ExpenseRequest request, CancellationToken ct);
    Task<ExpenseDetailsDto> UpdateAsync(int id, UpdateExpenseRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
    Task AnswerAsync(int id, AnswerRequest request, CancellationToken ct);
    Task RemindAsync(int id, CancellationToken ct);
}

/// <summary>
/// Loads the data, checks the rights and calls the methods of Expense; the rules themselves live in the entity.
/// </summary>
public sealed class ExpenseService(IAppDbContext db, ICurrentUser currentUser, IAuditLog audit, IReceiptStorage storage, TimeProvider time) : IExpenseService
{
    /// <summary>An expense cannot be older than 90 days (checked when it is submitted).</summary>
    public const int MaxAgeDays = 90;

    /// <summary>The largest page of "My expenses".</summary>
    public const int MaxListPageSize = 1000;

    public async Task<ExpensePage> ListMineAsync(ExpenseFilter filter, CancellationToken ct)
    {
        // Needs a role and an active employee, otherwise a 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);

        // Only reading, so changes are not tracked
        var query = db.Expenses.AsNoTracking().Where(e => e.EmployeeId == me.Id);

        if (filter.Status is { } status)
        {
            query = query.Where(e => e.Status == status);
        }

        if (filter.ProjectId is { } projectId)
        {
            query = query.Where(e => e.ProjectId == projectId);
        }

        if (filter.From is { } from)
        {
            query = query.Where(e => e.ExpenseDate >= from);
        }

        if (filter.To is { } to)
        {
            query = query.Where(e => e.ExpenseDate <= to);
        }

        // The website filters by itself, so up to 1000 rows are allowed
        var page = Math.Clamp(filter.Page, 1, Paging.MaxPage);
        var size = Math.Clamp(filter.PageSize, 1, MaxListPageSize);

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(e => e.ExpenseDate).ThenByDescending(e => e.Id) // the newest first
            .Skip((page - 1) * size).Take(size)                                  // only the rows of this page
            .Select(e => new ExpenseListItem(                                    // only the fields that are needed
                e.Id, e.ExpenseDate, e.VendorId, e.Vendor.Name, e.ProjectId, e.Project.Code, e.Project.Name, e.Category,
                e.Amount, e.VatAmount, e.Status, e.Receipts.Count(), e.Description, e.ReceiptNumber,
                e.QuestionAskedAt != null))
            .ToListAsync(ct);

        return new ExpensePage(items, total, page, size);
    }

    public async Task<ExpenseDetailsDto> GetAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.All); // a role is needed even for looking
        var viewer = await currentUser.GetViewerAsync(ct);

        // Include joins the related tables; VisibleTo is the rule of who sees what
        var expense = await db.Expenses.AsNoTracking()
            .Include(e => e.Employee).ThenInclude(e => e.Manager)
            .Include(e => e.Vendor)
            .Include(e => e.Project)
            .Include(e => e.PaidBy)
            .Include(e => e.Receipts)
            .Include(e => e.Approvals).ThenInclude(a => a.Approver)
            .Include(e => e.Transfers)
            .Include(e => e.Messages).ThenInclude(m => m.Author)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Expense not found."); // somebody else's expense is "not found" too

        return ToDetails(expense, viewer, LtTime.UtcNow(time));
    }

    public async Task<ExpenseDetailsDto> CreateAsync(ExpenseRequest request, CancellationToken ct)
    {
        // Needs a role and an active employee, otherwise a 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);

        // The hire date is needed for the rule "no expense before the hire date"
        var hireDate = await db.Employees.Where(x => x.Id == me.Id).Select(x => x.HireDate).FirstAsync(ct);

        var details = request.ToDetails();
        await ValidateDetailsAsync(details, hireDate, checkMaxAge: true, ct); // rules that need the database
        _ = Expense.Create(me.Id, details); // the rules of the entity (amount, VAT, client entertainment) fail before the transaction starts

        // The expense and the audit entry are saved in one SERIALIZABLE transaction, so duplicates sent at the same
        // time do not get through. After a temporary error the whole block runs again from the start.
        var strategy = db.Database.CreateExecutionStrategy();
        var attempt = 0;
        var expenseId = await strategy.ExecuteAsync(async () =>
        {
            if (attempt++ > 0)
            {
                db.ChangeTracker.Clear();
            }

            await using var transaction = await db.BeginSerializableTransactionAsync(ct);
            await EnsureNotDuplicateAsync(details, expenseId: null, me.Id, ct);
            var expense = Expense.Create(me.Id, details);
            db.Expenses.Add(expense);

            // The Id exists only after the first SaveChanges, and the audit entry needs it
            await db.SaveChangesAsync(ct);
            audit.Add(AuditActions.ExpenseCreated, nameof(Expense), expense.Id.ToString(), new("{0}", expense.Amount));
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return expense.Id;
        });

        return await GetAsync(expenseId, ct);
    }

    public async Task<ExpenseDetailsDto> UpdateAsync(int id, UpdateExpenseRequest request, CancellationToken ct)
    {
        // Needs a role and an active employee, otherwise a 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var viewer = await currentUser.GetViewerAsync(ct);

        // With change tracking; somebody else's expense is "not found"
        var expense = await db.Expenses
            .Include(e => e.Employee)
            .Include(e => e.Receipts)
            .Include(e => e.Approvals)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Expense not found.");

        // First the rights and the status (403 / 400), only then the fields
        expense.EnsureCanBeModifiedBy(me.Id);
        db.UseClientRowVersion(expense, request.RowVersion); // compare with the version the person saw

        var details = request.Expense.ToDetails();

        // The 90-day limit only when the date changes, otherwise an expense rejected long ago could not be corrected
        await ValidateDetailsAsync(details, expense.Employee.HireDate, checkMaxAge: details.ExpenseDate != expense.ExpenseDate, ct);
        await EnsureNotDuplicateAsync(details, expense.Id, me.Id, ct); // the expense is not a duplicate of itself

        var before = ExpenseSnapshot.Of(expense);
        expense.UpdateDetails(details, me.Id); // a corrected rejected expense becomes "Submitted" again
        audit.Add(AuditActions.ExpenseUpdated, nameof(Expense), expense.Id.ToString(),
            await before.ChangesToAsync(ExpenseSnapshot.Of(expense), db, ct));
        await db.SaveWithConcurrencyCheckAsync(ct);

        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        // Needs a role and an active employee, otherwise a 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var viewer = await currentUser.GetViewerAsync(ct);

        // Documents and approvals are deleted with it (cascade)
        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .Include(e => e.Approvals)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Expense not found.");

        expense.EnsureCanBeDeletedBy(me.Id); // approved and paid expenses are kept (accounting)

        var files = expense.Receipts.Select(r => r.StoredName).ToList();
        db.Expenses.Remove(expense);
        audit.Add(AuditActions.ExpenseDeleted, nameof(Expense), id.ToString(),
            new("{0}, {1}, documents: {2}", expense.Status, expense.Amount, files.Count));
        await db.SaveWithConcurrencyCheckAsync(ct);

        // The files are deleted only after the database has been saved
        foreach (var storedName in files)
        {
            await storage.DeleteAsync(storedName, ct);
        }
    }

    public async Task AnswerAsync(int id, AnswerRequest request, CancellationToken ct)
    {
        var (expense, me) = await LoadOwnAsync(id, ct);
        expense.Answer(me.Id, request.Text, LtTime.UtcNow(time));
        audit.Add(AuditActions.QuestionAnswered, nameof(Expense), expense.Id.ToString());
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    public async Task RemindAsync(int id, CancellationToken ct)
    {
        var (expense, me) = await LoadOwnAsync(id, ct);
        expense.Remind(me.Id, LtTime.UtcNow(time));
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    /// <summary>An expense of the person who asks; somebody else's is a 404 here.</summary>
    private async Task<(Expense Expense, CurrentEmployee Me)> LoadOwnAsync(int id, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var expense = await db.Expenses
            .Include(e => e.Messages)
            .FirstOrDefaultAsync(e => e.Id == id && e.EmployeeId == me.Id, ct)
            ?? throw new NotFoundException("Expense not found.");
        return (expense, me);
    }

    /// <summary>The final check on the server: VAT rate, active vendor and project, date. checkMaxAge = false when correcting without a new date.</summary>
    private async Task ValidateDetailsAsync(ExpenseDetails d, DateOnly hireDate, bool checkMaxAge, CancellationToken ct)
    {
        if (!VatCalculator.AllowedRates.Contains(d.VatRate))
        {
            throw new BusinessRuleException(new("Allowed VAT rates: {0}%.", string.Join(", ", VatCalculator.AllowedRates)), "vatRate");
        }

        // An inactive vendor cannot be chosen for a new expense
        var vatCode = await db.Vendors.Where(v => v.Id == d.VendorId && v.IsActive).Select(v => v.VatCode).FirstOrDefaultAsync(ct)
            ?? throw new BusinessRuleException("Choose an active vendor.", "vendorId");
        if (vatCode.Length == 0 && d.VatRate != 0)
        {
            throw new BusinessRuleException("This vendor is not a VAT payer, so the VAT rate is 0%.", "vatRate");
        }

        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == d.ProjectId && p.IsActive, ct)
            ?? throw new BusinessRuleException("Choose an active project.", "projectId");

        // "Today" is Lithuanian
        var today = LtTime.Today(time);
        if (d.ExpenseDate > today)
        {
            throw new BusinessRuleException("The date cannot be in the future.", "expenseDate");
        }

        if (checkMaxAge && d.ExpenseDate < today.AddDays(-MaxAgeDays))
        {
            throw new BusinessRuleException(new("The expense cannot be more than {0} days old.", MaxAgeDays), "expenseDate");
        }

        if (d.ExpenseDate < hireDate)
        {
            throw new BusinessRuleException("The date cannot be before the hire date.", "expenseDate");
        }

        if (!project.Covers(d.ExpenseDate))
        {
            var end = project.EndDate?.ToString("yyyy-MM-dd") ?? "…";
            throw new BusinessRuleException(new("The date must be within the project period ({0} – {1}).", project.StartDate, end), "expenseDate");
        }
    }

    /// <summary>
    /// A duplicate: an expense of the same employee, vendor and date with the same amount or document no. (409).
    /// </summary>
    private async Task EnsureNotDuplicateAsync(ExpenseDetails d, int? expenseId, int employeeId, CancellationToken ct)
    {
        var amount = d.Amount;
        var receiptNumber = d.ReceiptNumber.Trim().ToUpperInvariant();
        var duplicateId = await db.Expenses
            .Where(e => e.EmployeeId == employeeId && e.VendorId == d.VendorId && e.ExpenseDate == d.ExpenseDate &&
                        (e.Amount == amount || e.ReceiptNumber == receiptNumber) &&
                        (expenseId == null || e.Id != expenseId)) // when correcting, the expense itself does not count
            .Select(e => (int?)e.Id)
            .FirstOrDefaultAsync(ct);
        if (duplicateId is not null)
        {
            throw new ConflictException(new("The same expense is already registered (no. {0}).", duplicateId));
        }
    }

    private static ExpenseDetailsDto ToDetails(Expense e, Viewer viewer, DateTime utcNow)
    {
        var me = viewer.EmployeeId;
        var canEdit = me is int editor && e.CanBeModifiedBy(editor);

        // The manager who is responsible for the expense approves it; the accountant pays, but not as the author or the approver (four eyes)
        var canApprove = e.Status == ExpenseStatus.Submitted && ExpenseAccess.IsInApproverScope(e, viewer);
        var canPay = e is { Status: ExpenseStatus.Approved, TransferSentAt: null } && viewer.IsAccountant &&
                     me != e.EmployeeId && me != e.LastApproverId;

        var canSendBack = e is { Status: ExpenseStatus.Approved, TransferSentAt: null } && viewer.IsAccountant && me != e.EmployeeId;

        return new ExpenseDetailsDto(
            e.Id, e.EmployeeId, e.Employee.FullName,
            e.VendorId, e.Vendor.Name, e.Vendor.VatCode,
            e.ProjectId, e.Project.Code, e.Project.Name,
            e.ExpenseDate, e.Amount, e.VatRate, e.VatAmount, e.Category, e.DocumentType,
            e.Description, e.Participants, e.ReceiptNumber, e.BuyerNamed, e.Status,
            e.CreatedAt, e.UpdatedAt, e.PaidAt, e.PaymentReference, e.PaidBy?.FullName,
            e.Receipts.Select(r => new ReceiptDto(
                r.Id, r.FileName, r.ContentType, r.FileSize, r.UploadedAt,
                r.RecognizedAmount, r.RecognizedDate, r.RecognizedVendor, r.RecognitionStatus)).ToList(),
            e.Approvals.OrderBy(a => a.DecidedAt)
                .Select(a => new ApprovalDto(a.Id, a.Approver.FullName, a.Decision, a.Comment, a.DecidedAt)).ToList(),
            e.Messages.OrderBy(m => m.SentAt).ThenBy(m => m.Id)
                .Select(m => new MessageDto(m.Id, m.Author.FullName, m.Kind, m.Text, m.SentAt)).ToList(),
            e.QuestionAskedAt is not null,
            e.SubmittedAt ?? e.CreatedAt,
            e.RemindedAt,
            viewer.IsAccountant ? e.OpenTransfer?.PaymentOrderId : null,
            e.RowVersion,
            new ExpensePermissions(
                canEdit,
                CanDelete: me is int author && e.CanBeDeletedBy(author),
                canApprove,
                CanAnswer: me is int asked && e.CanBeAnsweredBy(asked),
                CanRemind: me is int waiting && e.CanBeRemindedBy(waiting, utcNow),
                canPay,
                canSendBack,
                ExpenseAccess.CanViewReceipts(e, viewer)));
    }
}
