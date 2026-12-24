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
                VendorName = ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode),
                VendorVatCode = e.Vendor!.VatCode ?? string.Empty,
                ProjectCode = e.Project.Code,
                e.Category,
                e.DocumentType,
                e.Amount,
                e.VatRate,
                e.VatAmount,
                e.BuyerNamed,
                e.Status,
                e.PaymentReference,
                e.CompanyCard,
            })
            .ToListAsync(ct);

        var withVat = data
            .Select(d => (Expense: d, Vat: VatCalculator.ReturnOf(d.VatAmount, d.Amount, d.DocumentType, d.Category, d.BuyerNamed, d.VendorVatCode)))
            .ToList();
        var rows = withVat
            .Select(x => new MonthlyReportRow(
                x.Expense.Id, x.Expense.ExpenseDate, x.Expense.EmployeeId, x.Expense.EmployeeName, x.Expense.Department,
                x.Expense.VendorName, x.Expense.VendorVatCode, x.Expense.ProjectCode, x.Expense.Category, x.Expense.DocumentType,
                x.Expense.Amount, x.Expense.VatRate, x.Expense.VatAmount, x.Vat.Reclaimable, x.Vat.Lost,
                x.Expense.Status, x.Expense.PaymentReference, x.Expense.CompanyCard))
            .ToList();
        var lost = withVat
            .Where(x => x.Vat.Lost > 0m)
            .GroupBy(x => (x.Expense.VendorName, x.Vat.Reason))
            .Select(g => new LostVatRow(g.Key.VendorName, g.Key.Reason, g.Count(), g.Sum(x => x.Vat.Lost)))
            .OrderByDescending(r => r.Amount).ThenBy(r => r.VendorName)
            .ToList();

        return new MonthlyReportDto(
            year,
            month,
            rows,
            SummarizeByDepartment(rows),
            rows.Sum(r => r.Amount),
            rows.Sum(r => r.VatAmount),
            rows.Sum(r => r.DeductibleVat),
            rows.Where(r => r.CompanyCard).Sum(r => r.Amount),
            lost,
            rows.Sum(r => r.LostVat),
            await SumLostVatAsync(new DateOnly(year, 1, 1), to, ct),
            LtTime.UtcNow(time));
    }

    private async Task<decimal> SumLostVatAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        // Invoices lose nothing, so they stay in the database
        var papers = await db.Expenses.AsNoTracking()
            .Where(e => e.ExpenseDate >= from && e.ExpenseDate < to && e.VatAmount > 0m && e.DocumentType != DocumentType.VatInvoice &&
                (e.Status == ExpenseStatus.Approved || e.Status == ExpenseStatus.Paid))
            .Select(e => new { e.VatAmount, e.Amount, e.DocumentType, e.Category, e.BuyerNamed, VatCode = e.Vendor!.VatCode ?? string.Empty })
            .ToListAsync(ct);
        return papers.Sum(e => VatCalculator.ReturnOf(e.VatAmount, e.Amount, e.DocumentType, e.Category, e.BuyerNamed, e.VatCode).Lost);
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
