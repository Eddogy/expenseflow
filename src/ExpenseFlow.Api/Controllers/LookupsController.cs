using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Narrow lists for forms and filters: only the data needed for a choice (no budgets or clients).</summary>
[Route("api/v1/lookups")]
[Authorize(Roles = AppRoles.Staff)]
public sealed class LookupsController(ILookupService lookups) : ApiControllerBase
{
    /// <summary>Active vendors and projects, VAT rates and the default rate of each category.</summary>
    [HttpGet("expense-form")]
    public async Task<ExpenseFormLookups> ExpenseForm(CancellationToken ct) => await lookups.GetExpenseFormAsync(ct);

    /// <summary>The project filter of "My expenses": active projects and those where the user has expenses.</summary>
    [HttpGet("projects")]
    public async Task<IReadOnlyList<ProjectOption>> Projects(CancellationToken ct) => await lookups.GetMyProjectsAsync(ct);
}
