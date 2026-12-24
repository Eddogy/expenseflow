using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Reports and export.</summary>
[Route("api/v1")]
public sealed class ReportsController(IReportService reports) : ApiControllerBase
{
    /// <summary>The team report: how many expenses the team has in each status, and the approved and paid amounts
    /// by employee and month.</summary>
    [HttpGet("reports/department")]
    [Authorize(Roles = AppRoles.Manager)]
    public Task<DepartmentSummaryDto> Department([FromQuery] int year, CancellationToken ct) =>
        reports.GetDepartmentSummaryAsync(year, ct);

    /// <summary>The amounts of the 12 months of a year, to choose a month from.</summary>
    [HttpGet("reports/monthly/totals")]
    [Authorize(Roles = AppRoles.Accountant)]
    public Task<IReadOnlyList<MonthTotalDto>> MonthlyTotals([FromQuery] int year, CancellationToken ct) =>
        reports.GetYearAsync(year, ct);

    /// <summary>The monthly report: a summary by department and employee, approved and paid expenses,
    /// and reclaimable VAT.</summary>
    [HttpGet("reports/monthly")]
    [Authorize(Roles = AppRoles.Accountant)]
    public Task<MonthlyReportDto> Monthly([FromQuery] int year, [FromQuery] int month, CancellationToken ct) =>
        reports.GetMonthlyAsync(year, month, ct);

    /// <summary>The monthly report as a PDF (QuestPDF).</summary>
    [HttpGet("reports/monthly/pdf")]
    [Authorize(Roles = AppRoles.Accountant)]
    [Produces("application/pdf")]
    public async Task<IActionResult> MonthlyPdf([FromQuery] int year, [FromQuery] int month, CancellationToken ct)
    {
        var file = await reports.GetMonthlyPdfAsync(year, month, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }

    /// <summary>Export for accounting software: format = csv (UTF-8 with BOM, separator ;) or xml.</summary>
    [HttpGet("exports/monthly/{format}")]
    [Authorize(Roles = AppRoles.Accountant)]
    [Produces("text/csv", "application/xml")]
    public async Task<IActionResult> Export(string format, [FromQuery] int year, [FromQuery] int month, CancellationToken ct)
    {
        var file = await reports.ExportMonthlyAsync(year, month, format, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }
}
