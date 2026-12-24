namespace ExpenseFlow.Application.Services;

public interface IEmployeeService
{
    Task<IReadOnlyList<EmployeeDto>> ListAsync(bool? active, string? search, CancellationToken ct);
    Task<EmployeeDto> GetAsync(int id, CancellationToken ct);
    Task<EmployeeDto> CreateAsync(EmployeeRequest request, CancellationToken ct);
    Task<EmployeeDto> UpdateAsync(int id, EmployeeRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
}

/// <summary>
/// Employees (administrator only). The email is unique, the chain of managers must not be a circle, and an employee
/// with related records cannot be deleted, only made inactive (409).
/// </summary>
public sealed class EmployeeService(
    IAppDbContext db, ICurrentUser currentUser, IAccountSessions sessions, IUserDirectory directory, IAuditLog audit)
    : IEmployeeService
{
    public async Task<IReadOnlyList<EmployeeDto>> ListAsync(bool? active, string? search, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var query = db.Employees.AsNoTracking();
        if (active is { } isActive)
        {
            query = query.Where(e => e.IsActive == isActive);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var text = search.Trim();
            query = query.Where(e => (e.FirstName + " " + e.LastName).Contains(text) || e.Email.Contains(text) || e.Department.Contains(text));
        }

        return await SelectDto(query.OrderBy(e => e.LastName).ThenBy(e => e.FirstName)).ToListAsync(ct);
    }

    public async Task<EmployeeDto> GetAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        return await SelectDto(db.Employees.AsNoTracking().Where(e => e.Id == id)).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Employee not found.");
    }

    public async Task<EmployeeDto> CreateAsync(EmployeeRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        await ValidateAsync(request, existing: null, ct);
        var employee = new Employee();
        Apply(employee, request);
        db.Employees.Add(employee);
        await db.SaveChangesAsync(ct);
        return await GetAsync(employee.Id, ct);
    }

    public async Task<EmployeeDto> UpdateAsync(int id, EmployeeRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Employee not found.");
        await ValidateAsync(request, employee, ct);

        // Administrators cannot make themselves inactive: nobody could manage the system
        var me = await currentUser.GetEmployeeAsync(ct);
        if (employee.IsActive && !request.IsActive && me?.Id == id)
        {
            throw new BusinessRuleException("You cannot deactivate yourself.", "isActive");
        }

        // With active people in the team or active projects it is not allowed: they would have no manager
        if (employee.IsActive && !request.IsActive)
        {
            var hasActiveSubordinates = await db.Employees.AnyAsync(e => e.ManagerId == id && e.IsActive, ct);
            var hasActiveProjects = await db.Projects.AnyAsync(p => p.ManagerId == id && p.IsActive, ct);
            if (hasActiveSubordinates || hasActiveProjects)
            {
                throw new BusinessRuleException(
                    "This person still has active team members or projects. First assign another manager.", "isActive");
            }
        }

        var wasActive = employee.IsActive;
        var ibanChanged = !string.Equals(employee.Iban, request.Iban?.Trim() ?? string.Empty, StringComparison.OrdinalIgnoreCase);
        Apply(employee, request);

        // A changed IBAN is sensitive (a payment could go elsewhere), so it is audited; the IBAN itself is not written
        if (ibanChanged)
        {
            audit.Add(AuditActions.IbanChanged, "Employee", id.ToString());
        }

        await db.SaveChangesAsync(ct);

        // The sessions end, so that an inactive employee does not keep working with a valid cookie
        if (wasActive && !request.IsActive && employee.IdentityUserId is { } userId)
        {
            await sessions.InvalidateAsync(userId, ct);
        }

        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Employee not found.");

        var hasRelations =
            await db.Expenses.AnyAsync(e => e.EmployeeId == id || e.PaidById == id, ct) ||
            await db.Approvals.AnyAsync(a => a.ApproverId == id, ct) ||
            await db.ExpenseMessages.AnyAsync(m => m.AuthorId == id, ct) || // a manager who has only asked a question
            await db.PaymentOrders.AnyAsync(o => o.RequestedById == id, ct) ||
            await db.Projects.AnyAsync(p => p.ManagerId == id, ct) ||
            await db.Employees.AnyAsync(e => e.ManagerId == id, ct);
        if (hasRelations)
        {
            throw new ConflictException("The employee has related records, so they can only be deactivated, not deleted.");
        }

        db.Employees.Remove(employee);
        await db.SaveChangesAsync(ct);

        // An account without an employee loses its roles and sessions
        if (employee.IdentityUserId is { } removedUserId)
        {
            await sessions.RevokeAccessAsync(removedUserId, ct);
        }
    }

    private IQueryable<EmployeeDto> SelectDto(IQueryable<Employee> query) =>
        query.Select(e => new EmployeeDto(
            e.Id, e.FirstName, e.LastName, e.Email, e.Phone, e.Position, e.Department, e.Iban, e.HireDate, e.IsActive,
            e.ManagerId,
            e.Manager == null ? null : e.Manager.FirstName + " " + e.Manager.LastName,
            e.IdentityUserId != null,
            db.Expenses.Count(x => x.EmployeeId == e.Id),
            db.Projects.Count(p => p.ManagerId == e.Id && p.IsActive)));

    private async Task ValidateAsync(EmployeeRequest r, Employee? existing, CancellationToken ct)
    {
        var id = existing?.Id;

        // The regex has already checked the format; here are the check digits
        if (!string.IsNullOrWhiteSpace(r.Iban) && !IbanValidator.IsValid(r.Iban))
        {
            throw new BusinessRuleException("This IBAN is not valid: the check digits do not match. Check that it was copied correctly.", "iban");
        }

        var email = r.Email.Trim().ToLowerInvariant();
        if (await db.Employees.AnyAsync(e => e.Email == email && (id == null || e.Id != id), ct))
        {
            throw new BusinessRuleException("An employee with this email already exists.", "email");
        }

        if (r.ManagerId is not { } managerId)
        {
            return;
        }

        if (managerId == id)
        {
            throw new BusinessRuleException("An employee cannot be their own manager.", "managerId");
        }

        var manager = await db.Employees.AsNoTracking()
            .Where(e => e.Id == managerId)
            .Select(e => new { e.IsActive, e.IdentityUserId })
            .FirstOrDefaultAsync(ct)
            ?? throw new BusinessRuleException("Manager not found.", "managerId");

        // A circle (A manages B and B manages A) would break the approval queue, so the whole chain upwards is checked
        if (id is { } employeeId && await IsInManagerChainAsync(managerId, employeeId, ct))
        {
            throw new BusinessRuleException("The chosen manager is in this employee's own team.", "managerId");
        }

        // Checked only when choosing a new manager, so that other data can be corrected freely
        var managerChanged = existing is null || existing.ManagerId != managerId;
        // Without the "Manager" role nobody could approve the expenses of the team
        if (managerChanged && manager.IdentityUserId is null)
        {
            throw new BusinessRuleException("The chosen employee has no account yet. The manager right is given on the page of that person.", "managerId");
        }

        if (managerChanged && !await directory.IsInRoleAsync(manager.IdentityUserId!, AppRoles.Manager, ct))
        {
            throw new BusinessRuleException("The chosen employee does not have the manager right. It is given on the page of that person.", "managerId");
        }

        if (managerChanged && !manager.IsActive)
        {
            throw new BusinessRuleException("Choose an active manager.", "managerId");
        }
    }

    /// <summary>Is the employee in the chain of managers above startId? seen protects from a circle that is already in the database.</summary>
    private async Task<bool> IsInManagerChainAsync(int startId, int employeeId, CancellationToken ct)
    {
        var seen = new HashSet<int>();
        int? current = startId;
        while (current is { } managerId && seen.Add(managerId))
        {
            if (managerId == employeeId)
            {
                return true;
            }

            current = await db.Employees.Where(e => e.Id == managerId).Select(e => e.ManagerId).FirstOrDefaultAsync(ct);
        }

        return false;
    }

    internal static void Apply(Employee employee, EmployeeRequest r)
    {
        employee.FirstName = r.FirstName.Trim();
        employee.LastName = r.LastName.Trim();
        employee.Email = r.Email.Trim().ToLowerInvariant();
        employee.Phone = r.Phone?.Trim() ?? string.Empty;
        employee.Position = r.Position.Trim();
        employee.Department = r.Department.Trim();
        employee.Iban = r.Iban?.Trim().ToUpperInvariant() ?? string.Empty;
        employee.HireDate = r.HireDate;
        employee.IsActive = r.IsActive;
        employee.ManagerId = r.ManagerId;
    }
}
