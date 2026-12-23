namespace ExpenseFlow.Application.Services;

public interface IReportService
{
    Task<DepartmentSummaryDto> GetDepartmentSummaryAsync(int year, CancellationToken ct);
    Task<IReadOnlyList<MonthTotalDto>> GetYearAsync(int year, CancellationToken ct);
    Task<MonthlyReportDto> GetMonthlyAsync(int year, int month, CancellationToken ct);
    Task<FileDownload> GetMonthlyPdfAsync(int year, int month, CancellationToken ct);
    Task<FileDownload> ExportMonthlyAsync(int year, int month, string format, CancellationToken ct);
}

/// <summary>Reports and the VAT that can be reclaimed.</summary>
public sealed class ReportService(
    IAppDbContext db,
    ICurrentUser currentUser,
    TimeProvider time,
    IPdfReportGenerator pdf,
    IEnumerable<IExportFormat> exportFormats) : IReportService
{
    /// <summary>The team report: expenses of the manager's team by employee and month,
    /// with counts by status and the approved and paid amounts.</summary>
    public async Task<DepartmentSummaryDto> GetDepartmentSummaryAsync(int year, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Manager);
        ValidateYear(year);
        var from = new DateOnly(year, 1, 1);
        var to = new DateOnly(year + 1, 1, 1);

        // One GROUP BY query: SQL Server counts and adds up (SUM with CASE), and only the summary reaches the program.
        var rows = await db.Expenses.AsNoTracking()
            .Where(e => e.Employee.ManagerId == me.Id && e.ExpenseDate >= from && e.ExpenseDate < to)
            .GroupBy(e => new
            {
                e.EmployeeId,
                Name = e.Employee.FirstName + " " + e.Employee.LastName,
                e.ExpenseDate.Month,
            })
            .Select(g => new DepartmentSummaryRow(
                g.Key.EmployeeId,
                g.Key.Name,
                g.Key.Month,
                g.Sum(e => e.Status == ExpenseStatus.Submitted ? 1 : 0),
                g.Sum(e => e.Status == ExpenseStatus.Approved ? 1 : 0),
                g.Sum(e => e.Status == ExpenseStatus.Paid ? 1 : 0),
                g.Sum(e => e.Status == ExpenseStatus.Rejected ? 1 : 0),
                g.Sum(e => e.Status != ExpenseStatus.Rejected ? e.Amount : 0m),
                g.Sum(e => e.Status == ExpenseStatus.Approved ? e.Amount : 0m),
                g.Sum(e => e.Status == ExpenseStatus.Paid ? e.Amount : 0m)))
            .ToListAsync(ct);

        var ordered = rows.OrderBy(r => r.EmployeeName).ThenBy(r => r.Month).ToList();
        return new DepartmentSummaryDto(
            year,
            ordered,
            ordered.Sum(r => r.TotalAmount),
            ordered.Sum(r => r.ApprovedAmount),
            ordered.Sum(r => r.PaidAmount));
    }

    /// <summary>The 12 months of a year, so that the accountant sees them all before opening one. Done is what the monthly
    /// report counts (approved and paid), Waiting is still with the managers.</summary>
    public async Task<IReadOnlyList<MonthTotalDto>> GetYearAsync(int year, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        ValidateYear(year);
        var from = new DateOnly(year, 1, 1);
        var to = from.AddYears(1);
        var rows = await db.Expenses.AsNoTracking()
            .Where(e => e.ExpenseDate >= from && e.ExpenseDate < to && e.Status != ExpenseStatus.Rejected)
            .GroupBy(e => e.ExpenseDate.Month)
            .Select(g => new
            {
                Month = g.Key,
                Done = g.Sum(e => e.Status == ExpenseStatus.Submitted ? 0m : e.Amount),
                Waiting = g.Sum(e => e.Status == ExpenseStatus.Submitted ? e.Amount : 0m),
            })
            .ToListAsync(ct);

        return Enumerable.Range(1, 12)
            .Select(month => (month, row: rows.FirstOrDefault(r => r.Month == month)))
            .Select(m => new MonthTotalDto($"{year}-{m.month:00}", m.row?.Done ?? 0m, m.row?.Waiting ?? 0m))
            .ToList();
    }

    /// <summary>The monthly report, accountant only: approved and paid expenses by the date of the expense,
    /// and a summary by department and employee. A manager sees the team in the team report.</summary>
    public async Task<MonthlyReportDto> GetMonthlyAsync(int year, int month, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        ValidateYear(year);
        if (month is < 1 or > 12)
        {
            throw new BusinessRuleException("The month must be from 1 to 12.", "month");
        }

        var from = new DateOnly(year, month, 1);
        var to = from.AddMonths(1);
        var data = await db.Expenses.AsNoTracking()
            .Where(e => e.ExpenseDate >= from && e.ExpenseDate < to &&
                (e.Status == ExpenseStatus.Approved || e.Status == ExpenseStatus.Paid))
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.ExpenseDate,
                e.EmployeeId,
                EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                e.Employee.Department,
                VendorName = e.Vendor.Name,
                VendorVatCode = e.Vendor.VatCode,
                ProjectCode = e.Project.Code,
                e.Category,
                e.DocumentType,
                e.Amount,
                e.VatRate,
                e.VatAmount,
                e.Status,
                e.PaymentReference,
            })
            .ToListAsync(ct);

        var rows = data
            .Select(d => new MonthlyReportRow(
                d.Id, d.ExpenseDate, d.EmployeeId, d.EmployeeName, d.Department, d.VendorName, d.VendorVatCode, d.ProjectCode,
                d.Category, d.DocumentType, d.Amount, d.VatRate, d.VatAmount,
                VatCalculator.Deductible(d.VatAmount, d.DocumentType, d.Category),
                d.Status, d.PaymentReference))
            .ToList();

        return new MonthlyReportDto(
            year,
            month,
            rows,
            SummarizeByDepartment(rows),
            rows.Sum(r => r.Amount),
            rows.Sum(r => r.VatAmount),
            rows.Sum(r => r.DeductibleVat),
            LtTime.UtcNow(time));
    }

    /// <summary>Departments and their employees. The totals come from the same rows as the table of the report,
    /// so the summary and the table always match.</summary>
    private static List<MonthlyDepartmentSummary> SummarizeByDepartment(List<MonthlyReportRow> rows) =>
        rows
            .GroupBy(r => r.Department)
            .OrderBy(department => department.Key)
            .Select(department =>
            {
                var employees = department
                    .GroupBy(r => r.EmployeeId)
                    .Select(employee => new MonthlyEmployeeSummary(
                        employee.Key,
                        employee.First().EmployeeName,
                        employee.Count(),
                        employee.Sum(r => r.Amount),
                        employee.Sum(r => r.VatAmount),
                        employee.Sum(r => r.DeductibleVat)))
                    .OrderBy(e => e.EmployeeName)
                    .ToList();

                return new MonthlyDepartmentSummary(
                    department.Key,
                    employees,
                    employees.Sum(e => e.ExpenseCount),
                    employees.Sum(e => e.Amount),
                    employees.Sum(e => e.VatAmount),
                    employees.Sum(e => e.DeductibleVat));
            })
            .ToList();

    public async Task<FileDownload> GetMonthlyPdfAsync(int year, int month, CancellationToken ct)
    {
        var report = await GetMonthlyAsync(year, month, ct);
        var bytes = pdf.Generate(report);
        return new FileDownload(new MemoryStream(bytes), "application/pdf", $"ExpenseFlow_{year}-{month:00}.pdf");
    }

    /// <summary>Export for accounting software. The format is chosen by its name (strategy).</summary>
    public async Task<FileDownload> ExportMonthlyAsync(int year, int month, string format, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        var exporter = exportFormats.FirstOrDefault(f => string.Equals(f.Name, format, StringComparison.OrdinalIgnoreCase))
            ?? throw new NotFoundException("This export format is not supported.");
        var report = await GetMonthlyAsync(year, month, ct);
        var bytes = exporter.Write(report);
        return new FileDownload(new MemoryStream(bytes), exporter.ContentType,
            $"ExpenseFlow_{year}-{month:00}{exporter.FileExtension}");
    }

    private static void ValidateYear(int year)
    {
        if (year is < 2000 or > 2100)
        {
            throw new BusinessRuleException("The year is not valid.", "year");
        }
    }
}
