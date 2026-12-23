namespace ExpenseFlow.Application.Services;

public interface ILookupService
{
    Task<ExpenseFormLookups> GetExpenseFormAsync(CancellationToken ct);

    Task<IReadOnlyList<ProjectOption>> GetMyProjectsAsync(CancellationToken ct);
}

/// <summary>
/// Lists for expense forms and filters. They are for all employees, so they have only the necessary fields
/// (no budgets or clients); the full lists (/vendors, /projects) are for the accountant and the administrator.
/// </summary>
public sealed class LookupService(IAppDbContext db, ICurrentUser currentUser, ICompanyService companies) : ILookupService
{
    public async Task<ExpenseFormLookups> GetExpenseFormAsync(CancellationToken ct)
    {
        var me = await currentUser.RequireEmployeeAsync(ct);

        // New expenses are offered only active vendors and projects
        var vendors = await db.Vendors.AsNoTracking()
            .Where(v => v.IsActive)
            .OrderBy(v => v.Name)
            .Select(v => new VendorOption(v.Id, v.Name, v.VatCode,
                db.Expenses.Where(e => e.VendorId == v.Id && e.EmployeeId == me.Id).OrderByDescending(e => e.Id)
                    .Select(e => (ExpenseCategory?)e.Category).FirstOrDefault() ?? v.Category))
            .ToListAsync(ct);
        var projects = await db.Projects.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.Code)
            .Select(p => new ProjectOption(p.Id, p.Code, p.Name, p.StartDate, p.EndDate))
            .ToListAsync(ct);

        // Every category has a default VAT rate, and only VatCalculator knows it
        var categories = Enum.GetValues<ExpenseCategory>()
            .Where(c => c != ExpenseCategory.PerDiem) // has its own form
            .Select(c => new CategoryOption(c, VatCalculator.DefaultRate(c)))
            .ToList();

        var hireDate = await db.Employees.Where(e => e.Id == me.Id).Select(e => e.HireDate).FirstAsync(ct);

        var us = await companies.CurrentAsync(ct);
        return new ExpenseFormLookups(vendors, projects, VatCalculator.AllowedRates, categories,
            new CompanyCard(us.Name, us.Code, us.VatCode, us.Address), hireDate);
    }

    /// <summary>The project filter of "My expenses": active projects and those where the person has expenses (even if the project is closed).</summary>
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
