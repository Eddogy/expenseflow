using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Ataskaitos ir eksportas (P10, P15).</summary>
[Route("api/v1")]
public sealed class ReportsController(IReportService reports) : ApiControllerBase
{
    /// <summary>Skyriaus suvestinė (P10): pavaldinių išlaidų kiekiai pagal būsenas, patvirtintos ir apmokėtos sumos
    /// pagal darbuotoją ir mėnesį.</summary>
    [HttpGet("reports/department")]
    [Authorize(Roles = AppRoles.Vadovas)]
    public Task<DepartmentSummaryDto> Department([FromQuery] int year, CancellationToken ct) =>
        reports.GetDepartmentSummaryAsync(year, ct);

    /// <summary>Mėnesio ataskaita (P15): suvestinė pagal skyrius ir darbuotojus, patvirtintos ir apmokėtos išlaidos,
    /// atskaitomas PVM (R14, R15).</summary>
    [HttpGet("reports/monthly")]
    [Authorize(Roles = AppRoles.Buhalteris)]
    public Task<MonthlyReportDto> Monthly([FromQuery] int year, [FromQuery] int month, CancellationToken ct) =>
        reports.GetMonthlyAsync(year, month, ct);

    /// <summary>Mėnesio ataskaita PDF formatu (QuestPDF).</summary>
    [HttpGet("reports/monthly/pdf")]
    [Authorize(Roles = AppRoles.Buhalteris)]
    [Produces("application/pdf")]
    public async Task<IActionResult> MonthlyPdf([FromQuery] int year, [FromQuery] int month, CancellationToken ct)
    {
        var file = await reports.GetMonthlyPdfAsync(year, month, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }

    /// <summary>Eksportas buhalterinei programai: format = csv (UTF-8 su BOM, skirtukas ;) arba xml.</summary>
    [HttpGet("exports/monthly/{format}")]
    [Authorize(Roles = AppRoles.Buhalteris)]
    [Produces("text/csv", "application/xml")]
    public async Task<IActionResult> Export(string format, [FromQuery] int year, [FromQuery] int month, CancellationToken ct)
    {
        var file = await reports.ExportMonthlyAsync(year, month, format, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }
}
