namespace ExpenseFlow.Application.Services;

public interface IAuditQueryService
{
    Task<AuditPage> ListAsync(AuditFilter filter, CancellationToken ct);
    Task<IReadOnlyList<AuditUserDto>> UsersAsync(CancellationToken ct);
}

/// <summary>Reading the audit log. Only for the administrator.</summary>
public sealed class AuditQueryService(IAppDbContext db, ICurrentUser currentUser, IUserDirectory users) : IAuditQueryService
{
    /// <summary>Everyone who has entries, for the list of the filter (by email).</summary>
    public async Task<IReadOnlyList<AuditUserDto>> UsersAsync(CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var ids = await db.AuditLogs.AsNoTracking().Where(a => a.UserId != null).Select(a => a.UserId!).Distinct().ToListAsync(ct);
        var emails = await users.GetEmailsAsync(ids, ct);
        return emails.Select(e => new AuditUserDto(e.Key, e.Value)).OrderBy(u => u.Email).ToList();
    }

    public async Task<AuditPage> ListAsync(AuditFilter filter, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var query = db.AuditLogs.AsNoTracking();

        // The dates of the filter are Lithuanian days, and the log is in UTC
        if (filter.From is { } from)
        {
            var fromUtc = LtTime.StartOfDayUtc(from);
            query = query.Where(a => a.OccurredAt >= fromUtc);
        }

        if (filter.To is { } to)
        {
            var toUtc = LtTime.StartOfDayUtc(to.AddDays(1));
            query = query.Where(a => a.OccurredAt < toUtc);
        }

        if (!string.IsNullOrWhiteSpace(filter.UserId))
        {
            query = query.Where(a => a.UserId == filter.UserId);
        }

        if (!string.IsNullOrWhiteSpace(filter.Action))
        {
            query = query.Where(a => a.Action == filter.Action);
        }

        var (page, size) = Paging.Normalize(filter.Page, filter.PageSize);
        var total = await query.CountAsync(ct);
        var rows = await query
            .OrderByDescending(a => a.OccurredAt).ThenByDescending(a => a.Id)
            .Skip((page - 1) * size).Take(size)
            .ToListAsync(ct);

        // The log has only the Id of the account; people see the email
        var emails = await users.GetEmailsAsync(rows.Where(r => r.UserId != null).Select(r => r.UserId!).Distinct(), ct);
        var items = rows
            .Select(a => new AuditLogDto(
                a.Id, a.OccurredAt, a.UserId,
                a.UserId != null && emails.TryGetValue(a.UserId, out var email) ? email : null,
                a.Action, a.EntityType, a.EntityId, LocalizedText.Read(a.Details, a.DetailsArgs)))
            .ToList();
        return new AuditPage(items, total, page, size);
    }
}

public interface IMyDataService
{
    Task<MyDataDto> GetAsync(CancellationToken ct);
}

/// <summary>
/// "My data" (the GDPR rights of access and portability): only one's own account, employee card and expenses, without the password hash.
/// </summary>
public sealed class MyDataService(IAppDbContext db, ICurrentUser currentUser, TimeProvider time) : IMyDataService
{
    public async Task<MyDataDto> GetAsync(CancellationToken ct)
    {
        var employee = await currentUser.GetEmployeeAsync(ct);
        EmployeeDto? employeeDto = null;
        IReadOnlyList<ExpenseListItem> expenses = [];
        IReadOnlyList<MyMessageDto> messages = [];
        IReadOnlyList<MyTripDto> trips = [];

        if (employee is not null)
        {
            expenses = await db.Expenses.AsNoTracking()
                .Where(e => e.EmployeeId == employee.Id)
                .OrderByDescending(e => e.ExpenseDate).ThenByDescending(e => e.Id)
                .Select(e => new ExpenseListItem(
                    e.Id, e.ExpenseDate, e.VendorId, ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode), e.ProjectId, e.Project.Code, e.Project.Name, e.Category,
                    e.Amount, e.VatAmount, e.Status, e.Receipts.Count(), e.Description, e.ReceiptNumber,
                    e.QuestionAskedAt != null))
                .ToListAsync(ct);

            messages = await db.ExpenseMessages.AsNoTracking()
                .Where(m => m.AuthorId == employee.Id)
                .OrderBy(m => m.SentAt).ThenBy(m => m.Id)
                .Select(m => new MyMessageDto(m.ExpenseId, m.Kind, m.Text, m.SentAt))
                .ToListAsync(ct);

            trips = await db.Expenses.AsNoTracking()
                .Where(e => e.EmployeeId == employee.Id && e.Trip != null)
                .OrderByDescending(e => e.ExpenseDate)
                .Select(e => new MyTripDto(e.Id, e.Trip!.CountryCode, e.Trip.From, e.Trip.LeftAt, e.Trip.To, e.Trip.BackAt))
                .ToListAsync(ct);

            employeeDto = await db.Employees.AsNoTracking()
                .Where(e => e.Id == employee.Id)
                .Select(e => new EmployeeDto(
                    e.Id, e.FirstName, e.LastName, e.Email, e.Phone, e.Position, e.Department,
                    e.Iban, // people see their own IBAN in full
                    e.HireDate, e.IsActive, e.ManagerId,
                    e.Manager == null ? null : e.Manager.FirstName + " " + e.Manager.LastName,
                    e.IdentityUserId != null,
                    expenses.Count,
                    db.Projects.Count(p => p.ManagerId == e.Id && p.IsActive)))
                .FirstOrDefaultAsync(ct);
        }

        return new MyDataDto(currentUser.Email ?? string.Empty, currentUser.Roles, employeeDto, expenses, messages, trips, LtTime.UtcNow(time));
    }
}
