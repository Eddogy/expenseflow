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
/// Darbuotojų CRUD (tik administratorius). El. paštas unikalus, vadovų grandinėje negali būti ciklo, o darbuotojo
/// su susijusiais įrašais ištrinti negalima – tik deaktyvuoti (409).
/// </summary>
public sealed class EmployeeService(
    IAppDbContext db, ICurrentUser currentUser, IAccountSessions sessions, IUserDirectory directory, IAuditLog audit)
    : IEmployeeService
{
    public async Task<IReadOnlyList<EmployeeDto>> ListAsync(bool? active, string? search, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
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
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        return await SelectDto(db.Employees.AsNoTracking().Where(e => e.Id == id)).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Darbuotojas nerastas.");
    }

    public async Task<EmployeeDto> CreateAsync(EmployeeRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        await ValidateAsync(request, existing: null, ct);
        var employee = new Employee();
        Apply(employee, request);
        db.Employees.Add(employee);
        await db.SaveChangesAsync(ct);
        return await GetAsync(employee.Id, ct);
    }

    public async Task<EmployeeDto> UpdateAsync(int id, EmployeeRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Darbuotojas nerastas.");
        await ValidateAsync(request, employee, ct);

        // Administratorius negali deaktyvuoti savęs: sistema liktų be galinčio ją valdyti (R20)
        var me = await currentUser.GetEmployeeAsync(ct);
        if (employee.IsActive && !request.IsActive && me?.Id == id)
        {
            throw new BusinessRuleException("Savęs deaktyvuoti negalima.", "isActive");
        }

        // Su aktyviais pavaldiniais ar projektais deaktyvuoti negalima – jie liktų be vadovo
        if (employee.IsActive && !request.IsActive)
        {
            var hasActiveSubordinates = await db.Employees.AnyAsync(e => e.ManagerId == id && e.IsActive, ct);
            var hasActiveProjects = await db.Projects.AnyAsync(p => p.ManagerId == id && p.IsActive, ct);
            if (hasActiveSubordinates || hasActiveProjects)
            {
                throw new BusinessRuleException(
                    "Darbuotojo deaktyvuoti negalima, kol jis turi aktyvių pavaldinių ar projektų: pirmiausia paskirkite kitą vadovą.", "isActive");
            }
        }

        var wasActive = employee.IsActive;
        var ibanChanged = !string.Equals(employee.Iban, request.Iban.Trim(), StringComparison.OrdinalIgnoreCase);
        Apply(employee, request);

        // IBAN keitimas jautrus (galima nukreipti apmokėjimą), todėl auditojamas; pats IBAN nerašomas
        if (ibanChanged)
        {
            audit.Add(AuditActions.IbanChanged, "Employee", id.ToString(), "Darbuotojo IBAN pakeistas");
        }

        await db.SaveChangesAsync(ct);

        // Nutraukiamos sesijos, kad deaktyvuotas darbuotojas nedirbtų su galiojančiu slapuku (R16)
        if (wasActive && !request.IsActive && employee.IdentityUserId is { } userId)
        {
            await sessions.InvalidateAsync(userId, ct);
        }

        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Darbuotojas nerastas.");

        var hasRelations =
            await db.Expenses.AnyAsync(e => e.EmployeeId == id || e.PaidById == id, ct) ||
            await db.Approvals.AnyAsync(a => a.ApproverId == id, ct) ||
            await db.BankTransfers.AnyAsync(t => t.RequestedById == id, ct) ||
            await db.Projects.AnyAsync(p => p.ManagerId == id, ct) ||
            await db.Employees.AnyAsync(e => e.ManagerId == id, ct);
        if (hasRelations)
        {
            throw new ConflictException("Darbuotojas turi susijusių įrašų – jo ištrinti negalima, galima tik deaktyvuoti.");
        }

        db.Employees.Remove(employee);
        await db.SaveChangesAsync(ct);

        // Paskyra be darbuotojo netenka vaidmenų ir sesijų (R20)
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
            db.Expenses.Count(x => x.EmployeeId == e.Id)));

    private async Task ValidateAsync(EmployeeRequest r, Employee? existing, CancellationToken ct)
    {
        var id = existing?.Id;

        // Formatą jau patikrino regex; čia – kontrolinis skaičius
        if (!IbanValidator.IsValid(r.Iban))
        {
            throw new BusinessRuleException("IBAN neteisingas: nesutampa kontroliniai skaitmenys. Patikrinkite, ar gerai perrašėte.", "iban");
        }

        var email = r.Email.Trim().ToLowerInvariant();
        if (await db.Employees.AnyAsync(e => e.Email == email && (id == null || e.Id != id), ct))
        {
            throw new BusinessRuleException("Darbuotojas su tokiu el. paštu jau yra.", "email");
        }

        if (r.ManagerId is not { } managerId)
        {
            return;
        }

        if (managerId == id)
        {
            throw new BusinessRuleException("Darbuotojas negali būti pats sau vadovas.", "managerId");
        }

        var manager = await db.Employees.AsNoTracking()
            .Where(e => e.Id == managerId)
            .Select(e => new { e.IsActive, e.IdentityUserId })
            .FirstOrDefaultAsync(ct)
            ?? throw new BusinessRuleException("Vadovas nerastas.", "managerId");

        // Ciklas (A vadovas B, o B – A) sugadintų tvirtinimo eilę, todėl tikrinama visa grandinė aukštyn
        if (id is { } employeeId && await IsInManagerChainAsync(managerId, employeeId, ct))
        {
            throw new BusinessRuleException("Pasirinktas vadovas yra šio darbuotojo pavaldinys.", "managerId");
        }

        // Tikrinama tik renkantis naują vadovą, kad kitus duomenis būtų galima taisyti netrukdomai
        var managerChanged = existing is null || existing.ManagerId != managerId;
        // Be vaidmens „Vadovas“ pavaldinių išlaidų niekas negalėtų tvirtinti
        if (managerChanged && manager.IdentityUserId is null)
        {
            throw new BusinessRuleException("Pasirinktas darbuotojas dar neturi paskyros. Vadovo teisė suteikiama puslapyje „Paskyros ir vaidmenys“.", "managerId");
        }

        if (managerChanged && !await directory.IsInRoleAsync(manager.IdentityUserId!, AppRoles.Vadovas, ct))
        {
            throw new BusinessRuleException("Pasirinktas darbuotojas neturi vadovo teisės. Ji suteikiama puslapyje „Paskyros ir vaidmenys“.", "managerId");
        }

        if (managerChanged && !manager.IsActive)
        {
            throw new BusinessRuleException("Pasirinkite aktyvų vadovą.", "managerId");
        }
    }

    /// <summary>Ar darbuotojas yra vadovų grandinėje nuo startId aukštyn. seen – apsauga, jei DB ciklas jau yra.</summary>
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

    private static void Apply(Employee employee, EmployeeRequest r)
    {
        employee.FirstName = r.FirstName.Trim();
        employee.LastName = r.LastName.Trim();
        employee.Email = r.Email.Trim().ToLowerInvariant();
        employee.Phone = r.Phone.Trim();
        employee.Position = r.Position.Trim();
        employee.Department = r.Department.Trim();
        employee.Iban = r.Iban.Trim().ToUpperInvariant();
        employee.HireDate = r.HireDate;
        employee.IsActive = r.IsActive;
        employee.ManagerId = r.ManagerId;
    }
}
