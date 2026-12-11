namespace ExpenseFlow.Application.Services;

public interface IReportService
{
    Task<DepartmentSummaryDto> GetDepartmentSummaryAsync(int year, CancellationToken ct);
    Task<MonthlyReportDto> GetMonthlyAsync(int year, int month, CancellationToken ct);
    Task<FileDownload> GetMonthlyPdfAsync(int year, int month, CancellationToken ct);
    Task<FileDownload> ExportMonthlyAsync(int year, int month, string format, CancellationToken ct);
}

/// <summary>Ataskaitos. Atskaitomas PVM – R14, R15.</summary>
public sealed class ReportService(
    IAppDbContext db,
    ICurrentUser currentUser,
    TimeProvider time,
    IPdfReportGenerator pdf,
    IEnumerable<IExportFormat> exportFormats) : IReportService
{
    /// <summary>Skyriaus suvestinė (P10): vadovo pavaldinių išlaidos pagal darbuotoją ir mėnesį –
    /// kiekiai pagal būsenas, patvirtintos ir apmokėtos sumos.</summary>
    public async Task<DepartmentSummaryDto> GetDepartmentSummaryAsync(int year, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Vadovas);
        ValidateYear(year);
        var from = new DateOnly(year, 1, 1);
        var to = new DateOnly(year + 1, 1, 1);

        // Viena GROUP BY užklausa: kiekius ir sumas suskaičiuoja SQL Server (SUM su CASE), į programą keliauja tik suvestinė.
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
                g.Sum(e => e.Status == ExpenseStatus.Pateikta ? 1 : 0),
                g.Sum(e => e.Status == ExpenseStatus.Patvirtinta ? 1 : 0),
                g.Sum(e => e.Status == ExpenseStatus.Apmoketa ? 1 : 0),
                g.Sum(e => e.Status == ExpenseStatus.Atmesta ? 1 : 0),
                g.Sum(e => e.Status != ExpenseStatus.Atmesta ? e.Amount : 0m),
                g.Sum(e => e.Status == ExpenseStatus.Patvirtinta ? e.Amount : 0m),
                g.Sum(e => e.Status == ExpenseStatus.Apmoketa ? e.Amount : 0m)))
            .ToListAsync(ct);

        var ordered = rows.OrderBy(r => r.EmployeeName).ThenBy(r => r.Month).ToList();
        return new DepartmentSummaryDto(
            year,
            ordered,
            ordered.Sum(r => r.TotalAmount),
            ordered.Sum(r => r.ApprovedAmount),
            ordered.Sum(r => r.PaidAmount));
    }

    /// <summary>Mėnesio ataskaita (P15) – tik buhalteriui: patvirtintos ir apmokėtos išlaidos pagal išlaidos datą
    /// ir suvestinė pagal skyrius ir darbuotojus. Vadovas savo skyrių mato skyriaus suvestinėje (P10).</summary>
    public async Task<MonthlyReportDto> GetMonthlyAsync(int year, int month, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris);
        ValidateYear(year);
        if (month is < 1 or > 12)
        {
            throw new BusinessRuleException("Mėnuo turi būti nuo 1 iki 12.", "month");
        }

        var from = new DateOnly(year, month, 1);
        var to = from.AddMonths(1);
        var data = await db.Expenses.AsNoTracking()
            .Where(e => e.ExpenseDate >= from && e.ExpenseDate < to &&
                (e.Status == ExpenseStatus.Patvirtinta || e.Status == ExpenseStatus.Apmoketa))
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
                VatCalculator.Deductible(d.VatAmount, d.DocumentType, d.Category), // R14, R15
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

    /// <summary>skyriai, o juose – darbuotojai. Sumos skaičiuojamos iš tų pačių eilučių kaip ataskaitos lentelė,
    /// todėl suvestinė ir lentelė visada sutampa.</summary>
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

    /// <summary>Eksportas buhalterinei programai. Formatas parenkamas pagal pavadinimą (strategija).</summary>
    public async Task<FileDownload> ExportMonthlyAsync(int year, int month, string format, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris);
        var exporter = exportFormats.FirstOrDefault(f => string.Equals(f.Name, format, StringComparison.OrdinalIgnoreCase))
            ?? throw new NotFoundException("Toks eksporto formatas nepalaikomas.");
        var report = await GetMonthlyAsync(year, month, ct);
        var bytes = exporter.Write(report);
        return new FileDownload(new MemoryStream(bytes), exporter.ContentType,
            $"ExpenseFlow_{year}-{month:00}{exporter.FileExtension}");
    }

    private static void ValidateYear(int year)
    {
        if (year is < 2000 or > 2100)
        {
            throw new BusinessRuleException("Neteisingi metai.", "year");
        }
    }
}
