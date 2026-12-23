using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Employees: create, read, change and delete, in the same way as vendors and projects.</summary>
[Route("api/v1/employees")]
[Authorize(Roles = AppRoles.Administrator)]
public sealed class EmployeesController(IEmployeeService employees, IPeopleImportService import, InvitationService invitations) : ApiControllerBase
{
    /// <summary>The list of employees (administrator only), filtered by activity and search.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<EmployeeDto>> List([FromQuery] bool? active, [FromQuery] string? search, CancellationToken ct) =>
        await employees.ListAsync(active, search, ct);

    /// <summary>One employee; 404 if there is none.</summary>
    [HttpGet("{id:int}")]
    public async Task<EmployeeDto> Get(int id, CancellationToken ct) => await employees.GetAsync(id, ct);

    /// <summary>A new employee. Success is 201 Created with a Location header; an email already in use is a 400 on the field "email".</summary>
    [HttpPost]
    [ProducesResponseType<EmployeeDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<EmployeeDto>> Create(EmployeeRequest request, CancellationToken ct)
    {
        var created = await employees.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>How a list copied from Excel is understood and what has to be corrected. Saves nothing.</summary>
    [HttpPost("import/check")]
    public Task<PeopleImportResult> CheckImport(PeopleImportRequest request, CancellationToken ct) => import.CheckAsync(request.Text, ct);

    /// <summary>Adds everybody from the list or nobody: with a mistake in any line nothing is saved and the answer says where it is.</summary>
    [HttpPost("import")]
    public Task<PeopleImportResult> Import(PeopleImportRequest request, CancellationToken ct) => import.SaveAsync(request.Text, ct);

    /// <summary>Links with which people create their passwords. For those who have not joined yet; valid for 14 days and for one use.</summary>
    [HttpPost("invitations")]
    [ProducesResponseType<IReadOnlyList<InvitationDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IReadOnlyList<InvitationDto>> Invite(InvitePeopleRequest request, CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store"; // the links must not stay in any cache
        return await invitations.InviteAsync(request.EmployeeIds, ct);
    }

    /// <summary>Changes an employee: all fields are replaced.</summary>
    [HttpPut("{id:int}")]
    public async Task<EmployeeDto> Update(int id, EmployeeRequest request, CancellationToken ct) =>
        await employees.UpdateAsync(id, request, ct);

    /// <summary>Deletes an employee: 204 No Content on success, 409 if there are related records (then the employee can only be made inactive).</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await employees.DeleteAsync(id, ct);
        return NoContent();
    }
}
