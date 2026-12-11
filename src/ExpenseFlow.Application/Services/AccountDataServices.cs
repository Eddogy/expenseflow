namespace ExpenseFlow.Application.Services;

public interface IAuditQueryService
{
    Task<AuditPage> ListAsync(AuditFilter filter, CancellationToken ct);
    Task<IReadOnlyList<AuditUserDto>> UsersAsync(CancellationToken ct);
}

/// <summary>Audito žurnalo peržiūra. Mato buhalteris ir administratorius.</summary>
public sealed class AuditQueryService(IAppDbContext db, ICurrentUser currentUser, IUserDirectory users) : IAuditQueryService
{
    /// <summary>Visi, kas yra palikę įrašų – filtro sąrašui (pagal el. paštą).</summary>
    public async Task<IReadOnlyList<AuditUserDto>> UsersAsync(CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius, AppRoles.Buhalteris);
        var ids = await db.AuditLogs.AsNoTracking().Where(a => a.UserId != null).Select(a => a.UserId!).Distinct().ToListAsync(ct);
        var emails = await users.GetEmailsAsync(ids, ct);
        return emails.Select(e => new AuditUserDto(e.Key, e.Value)).OrderBy(u => u.Email).ToList();
    }

    public async Task<AuditPage> ListAsync(AuditFilter filter, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius, AppRoles.Buhalteris);
        var query = db.AuditLogs.AsNoTracking();

        // Filtro datos – Lietuvos dienos, o žurnale laikas UTC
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

        // Žurnale – tik paskyros Id; žmogui rodomas el. paštas
        var emails = await users.GetEmailsAsync(rows.Where(r => r.UserId != null).Select(r => r.UserId!).Distinct(), ct);
        var items = rows
            .Select(a => new AuditLogDto(
                a.Id, a.OccurredAt, a.UserId,
                a.UserId != null && emails.TryGetValue(a.UserId, out var email) ? email : null,
                a.Action, a.EntityType, a.EntityId, a.Details))
            .ToList();
        return new AuditPage(items, total, page, size);
    }
}

public interface IMyDataService
{
    Task<MyDataDto> GetAsync(CancellationToken ct);
}

/// <summary>
/// „Mano duomenys“ (BDAR susipažinimo ir perkėlimo teisės): tik savo paskyra, kortelė ir išlaidos, be slaptažodžio maišos.
/// </summary>
public sealed class MyDataService(IAppDbContext db, ICurrentUser currentUser, TimeProvider time) : IMyDataService
{
    public async Task<MyDataDto> GetAsync(CancellationToken ct)
    {
        var employee = await currentUser.GetEmployeeAsync(ct);
        EmployeeDto? employeeDto = null;
        IReadOnlyList<ExpenseListItem> expenses = [];

        if (employee is not null)
        {
            expenses = await db.Expenses.AsNoTracking()
                .Where(e => e.EmployeeId == employee.Id)
                .OrderByDescending(e => e.ExpenseDate).ThenByDescending(e => e.Id)
                .Select(e => new ExpenseListItem(
                    e.Id, e.ExpenseDate, e.VendorId, e.Vendor.Name, e.ProjectId, e.Project.Code, e.Project.Name, e.Category,
                    e.Amount, e.VatAmount, e.Status, e.Receipts.Count(), e.Description, e.ReceiptNumber))
                .ToListAsync(ct);

            employeeDto = await db.Employees.AsNoTracking()
                .Where(e => e.Id == employee.Id)
                .Select(e => new EmployeeDto(
                    e.Id, e.FirstName, e.LastName, e.Email, e.Phone, e.Position, e.Department,
                    e.Iban, // savo IBAN žmogus mato pilną
                    e.HireDate, e.IsActive, e.ManagerId,
                    e.Manager == null ? null : e.Manager.FirstName + " " + e.Manager.LastName,
                    e.IdentityUserId != null,
                    expenses.Count))
                .FirstOrDefaultAsync(ct);
        }

        return new MyDataDto(currentUser.Email ?? string.Empty, currentUser.Roles, employeeDto, expenses, LtTime.UtcNow(time));
    }
}
