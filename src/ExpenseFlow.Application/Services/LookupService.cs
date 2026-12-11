namespace ExpenseFlow.Application.Services;

public interface ILookupService
{
    Task<ExpenseFormLookups> GetExpenseFormAsync(CancellationToken ct);

    Task<IReadOnlyList<ProjectOption>> GetMyProjectsAsync(CancellationToken ct);
}

/// <summary>
/// Sąrašai išlaidų formoms ir filtrams. Skirti visiems darbuotojams, todėl atiduoda tik būtinus laukus
/// (be biudžetų ir klientų) – pilnas katalogas (/vendors, /projects) lieka buhalteriui ir administratoriui.
/// </summary>
public sealed class LookupService(IAppDbContext db, ICurrentUser currentUser) : ILookupService
{
    public async Task<ExpenseFormLookups> GetExpenseFormAsync(CancellationToken ct)
    {
        var me = await currentUser.RequireEmployeeAsync(ct);

        // R16: naujose išlaidose siūlomi tik aktyvūs pardavėjai ir projektai
        var vendors = await db.Vendors.AsNoTracking()
            .Where(v => v.IsActive)
            .OrderBy(v => v.Name)
            .Select(v => new VendorOption(v.Id, v.Name, v.VatCode, v.Category))
            .ToListAsync(ct);
        var projects = await db.Projects.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.Code)
            .Select(p => new ProjectOption(p.Id, p.Code, p.Name, p.StartDate, p.EndDate))
            .ToListAsync(ct);

        // Kiekvienai kategorijai – numatytasis PVM tarifas (R13), kurį skaičiuoja tik VatCalculator
        var categories = Enum.GetValues<ExpenseCategory>()
            .Select(c => new CategoryOption(c, VatCalculator.DefaultRate(c)))
            .ToList();

        var hireDate = await db.Employees.Where(e => e.Id == me.Id).Select(e => e.HireDate).FirstAsync(ct);

        return new ExpenseFormLookups(vendors, projects, VatCalculator.AllowedRates, categories, hireDate);
    }

    /// <summary>Projektų filtras „Mano išlaidose“: aktyvūs projektai ir tie, kuriuose žmogus turi savo išlaidų (net jei projektas jau uždarytas).</summary>
    public async Task<IReadOnlyList<ProjectOption>> GetMyProjectsAsync(CancellationToken ct)
    {
        var me = await currentUser.RequireEmployeeAsync(ct);
        return await db.Projects.AsNoTracking()
            .Where(p => p.IsActive || db.Expenses.Any(e => e.ProjectId == p.Id && e.EmployeeId == me.Id))
            .OrderBy(p => p.Code)
            .Select(p => new ProjectOption(p.Id, p.Code, p.Name, p.StartDate, p.EndDate))
            .ToListAsync(ct);
    }
}
