namespace ExpenseFlow.Application.Services;

public interface IExpenseQueryService
{
    Task<AllExpensesPage> ListAllAsync(AllExpensesFilter filter, CancellationToken ct);
}

/// <summary>
/// "All expenses": expenses joined with employees, vendors and projects. The database filters, sorts and
/// pages them, so only one page is sent.
/// </summary>
public sealed class ExpenseQueryService(IAppDbContext db, ICurrentUser currentUser) : IExpenseQueryService
{
    public const int MaxPageSize = 1000;

    public async Task<AllExpensesPage> ListAllAsync(AllExpensesFilter filter, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        // Explicit joins, so that one query brings data from four tables
        var query =
            from e in db.Expenses.AsNoTracking()
            join emp in db.Employees on e.EmployeeId equals emp.Id
            join v in db.Vendors on e.VendorId equals v.Id into vendors
            from v in vendors.DefaultIfEmpty() // a per diem has no vendor
            join p in db.Projects on e.ProjectId equals p.Id
            select new { e, emp, v, p };

        if (filter.Status is { } status)
        {
            query = query.Where(x => x.e.Status == status);
        }

        if (filter.EmployeeId is { } employeeId)
        {
            query = query.Where(x => x.e.EmployeeId == employeeId);
        }

        if (filter.ProjectId is { } projectId)
        {
            query = query.Where(x => x.e.ProjectId == projectId);
        }

        if (filter.VendorId is { } vendorId)
        {
            query = query.Where(x => x.e.VendorId == vendorId);
        }

        if (filter.From is { } from)
        {
            query = query.Where(x => x.e.ExpenseDate >= from);
        }

        if (filter.To is { } to)
        {
            query = query.Where(x => x.e.ExpenseDate <= to);
        }

        // ThenBy Id gives a stable order, so that pages do not repeat rows
        var ordered = filter.Sort switch
        {
            "date_desc" => query.OrderByDescending(x => x.e.ExpenseDate).ThenByDescending(x => x.e.Id),
            "date_asc" => query.OrderBy(x => x.e.ExpenseDate).ThenBy(x => x.e.Id),
            "amount_desc" => query.OrderByDescending(x => x.e.Amount).ThenBy(x => x.e.Id),
            "amount_asc" => query.OrderBy(x => x.e.Amount).ThenBy(x => x.e.Id),
            "employee" => query.OrderBy(x => x.emp.LastName).ThenBy(x => x.emp.FirstName).ThenBy(x => x.e.Id),
            "employee_desc" => query.OrderByDescending(x => x.emp.LastName).ThenByDescending(x => x.emp.FirstName).ThenBy(x => x.e.Id),
            _ => throw new BusinessRuleException("Unknown sort order.", "sort"),
        };

        // A limit, so that (page - 1) * pageSize does not overflow int
        var page = Math.Clamp(filter.Page, 1, 1_000_000);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);
        var total = await ordered.CountAsync(ct);

        var items = await ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new AllExpenseRow(
                x.e.Id, x.e.ExpenseDate, x.e.Amount, x.e.VatAmount, x.e.Category, x.e.DocumentType, x.e.Status,
                x.e.Description, x.emp.Id, x.emp.FirstName + " " + x.emp.LastName, x.emp.Department,
                x.e.VendorId, ExpenseTitle.Of(x.v.Name, x.e.Trip!.CountryCode), x.p.Id, x.p.Code, x.p.Name, x.e.ReceiptNumber, x.e.Receipts.Count))
            .ToListAsync(ct);

        return new AllExpensesPage(items, total, page, pageSize);
    }
}
