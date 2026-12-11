using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Siauri sąrašai formoms ir filtrams: tik tiek duomenų, kiek reikia pasirinkimui (be biudžetų ir klientų).</summary>
[Route("api/v1/lookups")]
[Authorize(Roles = AppRoles.Staff)]
public sealed class LookupsController(ILookupService lookups) : ApiControllerBase
{
    /// <summary>Aktyvūs pardavėjai ir projektai (R16), PVM tarifai ir numatytasis tarifas pagal kategoriją (R13).</summary>
    [HttpGet("expense-form")]
    public async Task<ExpenseFormLookups> ExpenseForm(CancellationToken ct) => await lookups.GetExpenseFormAsync(ct);

    /// <summary>Projektų filtras „Mano išlaidose“: aktyvūs projektai ir tie, kuriuose turite savo išlaidų.</summary>
    [HttpGet("projects")]
    public async Task<IReadOnlyList<ProjectOption>> Projects(CancellationToken ct) => await lookups.GetMyProjectsAsync(ct);
}
