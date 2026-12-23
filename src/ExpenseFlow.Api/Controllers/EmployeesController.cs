using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Employees: create, read, change and delete, in the same way as vendors and projects.</summary>
[Route("api/v1/employees")]
[Authorize(Roles = AppRoles.Administrator)]
public sealed class EmployeesController(IEmployeeService employees) : ApiControllerBase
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
