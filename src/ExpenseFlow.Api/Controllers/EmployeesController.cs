using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Darbuotojai: CRUD tuo pačiu šablonu kaip pardavėjai ir projektai.</summary>
[Route("api/v1/employees")]
[Authorize(Roles = AppRoles.Administratorius)]
public sealed class EmployeesController(IEmployeeService employees) : ApiControllerBase
{
    /// <summary>Darbuotojų sąrašas (tik administratorius) su filtrais: aktyvumas ir paieška.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<EmployeeDto>> List([FromQuery] bool? active, [FromQuery] string? search, CancellationToken ct) =>
        await employees.ListAsync(active, search, ct);

    /// <summary>Vienas darbuotojas. Jei jo nėra – 404.</summary>
    [HttpGet("{id:int}")]
    public async Task<EmployeeDto> Get(int id, CancellationToken ct) => await employees.GetAsync(id, ct);

    /// <summary>Naujas darbuotojas. Sėkmė – 201 Created ir antraštė Location; pasikartojantis el. paštas – 400 prie lauko „email“.</summary>
    [HttpPost]
    [ProducesResponseType<EmployeeDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<EmployeeDto>> Create(EmployeeRequest request, CancellationToken ct)
    {
        var created = await employees.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Darbuotojo pakeitimas: pakeičiami visi laukai.</summary>
    [HttpPut("{id:int}")]
    public async Task<EmployeeDto> Update(int id, EmployeeRequest request, CancellationToken ct) =>
        await employees.UpdateAsync(id, request, ct);

    /// <summary>Darbuotojo trynimas. 204 No Content – pavyko; jei darbuotojas turi susijusių įrašų – 409 (galima tik deaktyvuoti).</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await employees.DeleteAsync(id, ct);
        return NoContent();
    }
}
