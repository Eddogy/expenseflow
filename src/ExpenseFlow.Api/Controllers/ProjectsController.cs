using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Projektai: CRUD tuo pačiu šablonu kaip pardavėjai (GET sąrašas ir vienas, POST, PUT, DELETE).</summary>
[Route("api/v1/projects")]
// Vaidmuo tikrinamas čia ir dar kartą servise (defense in depth)
[Authorize(Roles = AppRoles.CatalogViewers)]
public sealed class ProjectsController(IProjectService projects) : ApiControllerBase
{
    /// <summary>Projektų sąrašas (P13) su filtrais: aktyvumas ir paieška.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<ProjectDto>> List([FromQuery] bool? active, [FromQuery] string? search, CancellationToken ct) =>
        await projects.ListAsync(active, search, ct);

    /// <summary>Vadovų pasirinkimas projekto formoje (tik buhalteris).</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpGet("managers")]
    public async Task<IReadOnlyList<ManagerOptionDto>> Managers(CancellationToken ct) => await projects.ListManagerOptionsAsync(ct);

    /// <summary>Vienas projektas. Jei jo nėra – 404.</summary>
    [HttpGet("{id:int}")]
    public async Task<ProjectDto> Get(int id, CancellationToken ct) => await projects.GetAsync(id, ct);

    /// <summary>Naujas projektas (tik buhalteris). Sėkmė – 201 Created ir antraštė Location; pasikartojantis kodas – 400 prie lauko „code“.</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpPost]
    [ProducesResponseType<ProjectDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ProjectDto>> Create(ProjectRequest request, CancellationToken ct)
    {
        var created = await projects.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Projekto pakeitimas (tik buhalteris): pakeičiami visi laukai.</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpPut("{id:int}")]
    public async Task<ProjectDto> Update(int id, ProjectRequest request, CancellationToken ct) =>
        await projects.UpdateAsync(id, request, ct);

    /// <summary>Projekto trynimas (tik buhalteris). 204 No Content – pavyko; jei projektas turi išlaidų – 409 (galima tik deaktyvuoti).</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await projects.DeleteAsync(id, ct);
        return NoContent();
    }
}
