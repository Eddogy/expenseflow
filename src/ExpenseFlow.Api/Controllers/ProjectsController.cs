using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Projects: create, read, change and delete, in the same way as vendors.</summary>
[Route("api/v1/projects")]
// The role is checked here and once more in the service (defence in depth)
[Authorize(Roles = AppRoles.CatalogViewers)]
public sealed class ProjectsController(IProjectService projects) : ApiControllerBase
{
    /// <summary>The list of projects, filtered by activity and search.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<ProjectDto>> List([FromQuery] bool? active, [FromQuery] string? search, CancellationToken ct) =>
        await projects.ListAsync(active, search, ct);

    /// <summary>Managers to choose from in the project form (accountant only).</summary>
    [Authorize(Roles = AppRoles.Accountant)]
    [HttpGet("managers")]
    public async Task<IReadOnlyList<ManagerOptionDto>> Managers(CancellationToken ct) => await projects.ListManagerOptionsAsync(ct);

    /// <summary>One project; 404 if there is none.</summary>
    [HttpGet("{id:int}")]
    public async Task<ProjectDto> Get(int id, CancellationToken ct) => await projects.GetAsync(id, ct);

    /// <summary>A new project (accountant only). Success is 201 Created with a Location header; a code already in use is a 400 on the field "code".</summary>
    [Authorize(Roles = AppRoles.Accountant)]
    [HttpPost]
    [ProducesResponseType<ProjectDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ProjectDto>> Create(ProjectRequest request, CancellationToken ct)
    {
        var created = await projects.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Changes a project (accountant only): all fields are replaced.</summary>
    [Authorize(Roles = AppRoles.Accountant)]
    [HttpPut("{id:int}")]
    public async Task<ProjectDto> Update(int id, ProjectRequest request, CancellationToken ct) =>
        await projects.UpdateAsync(id, request, ct);

    /// <summary>Deletes a project (accountant only): 204 No Content on success, 409 if it has expenses (then it can only be made inactive).</summary>
    [Authorize(Roles = AppRoles.Accountant)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await projects.DeleteAsync(id, ct);
        return NoContent();
    }
}
