namespace ExpenseFlow.Application.Services;

public interface IProjectService
{
    Task<IReadOnlyList<ProjectDto>> ListAsync(bool? active, string? search, CancellationToken ct);
    Task<ProjectDto> GetAsync(int id, CancellationToken ct);
    Task<IReadOnlyList<ManagerOptionDto>> ListManagerOptionsAsync(CancellationToken ct);
    Task<ProjectDto> CreateAsync(ProjectRequest request, CancellationToken ct);
    Task<ProjectDto> UpdateAsync(int id, ProjectRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
}

/// <summary>
/// Projects and how much of their budget is used.
/// Used budget is the sum of approved and paid expenses (R6), added up by the database.
/// Only an accountant changes projects. A project that has expenses can be deactivated, not deleted (409).
/// </summary>
public sealed class ProjectService(IAppDbContext db, ICurrentUser currentUser, IUserDirectory directory) : IProjectService
{
    public async Task<IReadOnlyList<ProjectDto>> ListAsync(bool? active, string? search, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris, AppRoles.Administratorius); // administratorius – tik peržiūra
        var query = db.Projects.AsNoTracking();
        if (active is { } isActive)
        {
            query = query.Where(p => p.IsActive == isActive);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var text = search.Trim();
            query = query.Where(p => p.Code.Contains(text) || p.Name.Contains(text) || p.ClientName.Contains(text));
        }

        return await SelectDto(query.OrderBy(p => p.Code)).ToListAsync(ct);
    }

    /// <summary>
    /// Who can be put in charge of a project: people with the manager role, and those already in charge of one.
    /// A short separate list, because an accountant may not see the full employee list with IBANs (NF22).
    /// </summary>
    public async Task<IReadOnlyList<ManagerOptionDto>> ListManagerOptionsAsync(CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris);
        var managers = await directory.ListUserIdsInRoleAsync(AppRoles.Vadovas, ct);
        return await db.Employees.AsNoTracking()
            .Where(e => (e.IdentityUserId != null && managers.Contains(e.IdentityUserId)) || db.Projects.Any(p => p.ManagerId == e.Id))
            .OrderBy(e => e.LastName).ThenBy(e => e.FirstName)
            .Select(e => new ManagerOptionDto(e.Id, e.FirstName + " " + e.LastName, e.Position, e.IsActive))
            .ToListAsync(ct);
    }

    public async Task<ProjectDto> GetAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris, AppRoles.Administratorius);
        return await FindAsync(id, ct);
    }

    public async Task<ProjectDto> CreateAsync(ProjectRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris); // keisti gali tik buhalteris
        await ValidateAsync(request, existing: null, ct);
        var project = new Project();
        Apply(project, request);
        db.Projects.Add(project);
        await db.SaveChangesAsync(ct);
        return await FindAsync(project.Id, ct);
    }

    public async Task<ProjectDto> UpdateAsync(int id, ProjectRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris); // keisti gali tik buhalteris
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundException("Projektas nerastas.");
        await ValidateAsync(request, project, ct);
        Apply(project, request);
        await db.SaveChangesAsync(ct);
        return await FindAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris);
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new NotFoundException("Projektas nerastas.");
        if (await db.Expenses.AnyAsync(e => e.ProjectId == id, ct))
        {
            throw new ConflictException("Projektas turi išlaidų – jo ištrinti negalima, galima tik deaktyvuoti.");
        }

        db.Projects.Remove(project);
        await db.SaveChangesAsync(ct);
    }

    private async Task<ProjectDto> FindAsync(int id, CancellationToken ct) =>
        await SelectDto(db.Projects.AsNoTracking().Where(p => p.Id == id)).FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("Projektas nerastas.");

    // Biudžeto panaudojimas ir išlaidų skaičius skaičiuojami duomenų bazėje (subužklausos), o ne kode
    private IQueryable<ProjectDto> SelectDto(IQueryable<Project> query) =>
        query.Select(p => new ProjectDto(
            p.Id, p.Code, p.Name, p.ClientName, p.BudgetLimit,
            db.Expenses
                .Where(e => e.ProjectId == p.Id && (e.Status == ExpenseStatus.Patvirtinta || e.Status == ExpenseStatus.Apmoketa))
                .Sum(e => (decimal?)e.Amount) ?? 0m,
            p.StartDate, p.EndDate, p.IsActive, p.ManagerId,
            p.Manager.FirstName + " " + p.Manager.LastName,
            db.Expenses.Count(e => e.ProjectId == p.Id)));

    private async Task ValidateAsync(ProjectRequest r, Project? existing, CancellationToken ct)
    {
        if (r.EndDate is { } end && end < r.StartDate)
        {
            throw new BusinessRuleException("Pabaigos data negali būti ankstesnė už pradžios.", "endDate");
        }

        var code = r.Code.Trim().ToUpperInvariant();
        var id = existing?.Id;
        if (await db.Projects.AnyAsync(p => p.Code == code && (id == null || p.Id != id), ct))
        {
            throw new BusinessRuleException("Projektas su tokiu kodu jau yra.", "code");
        }

        // Only a NEW choice is checked: after a manager leaves, the budget of an old project must still be editable
        if (existing?.ManagerId == r.ManagerId)
        {
            return;
        }

        var account = await db.Employees
            .Where(e => e.Id == r.ManagerId && e.IsActive)
            .Select(e => new { e.IdentityUserId })
            .FirstOrDefaultAsync(ct)
            ?? throw new BusinessRuleException("Pasirinkite aktyvų darbuotoją.", "managerId");
        if (account.IdentityUserId is null || !await directory.IsInRoleAsync(account.IdentityUserId, AppRoles.Vadovas, ct))
        {
            throw new BusinessRuleException("Pasirinktas darbuotojas neturi vadovo teisės.", "managerId");
        }
    }

    private static void Apply(Project project, ProjectRequest r)
    {
        project.Code = r.Code.Trim().ToUpperInvariant();
        project.Name = r.Name.Trim();
        project.ClientName = r.ClientName.Trim();
        project.BudgetLimit = r.BudgetLimit;
        project.StartDate = r.StartDate;
        project.EndDate = r.EndDate;
        project.IsActive = r.IsActive;
        project.ManagerId = r.ManagerId;
    }
}
