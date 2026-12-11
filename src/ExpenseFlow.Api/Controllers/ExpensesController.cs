using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Išlaidos. Vaidmuo tikrinamas čia ([Authorize]), o teisė į konkrečią išlaidą – servise (gynyba gilyn).
/// Kiekvienas veiksmas turi savo vaidmenų sąrašą, todėl [Authorize] rašomas prie metodo, ne prie klasės.
/// </summary>
[Route("api/v1/expenses")]
public sealed class ExpensesController(IExpenseService expenses, IExpenseQueryService allExpenses) : ApiControllerBase
{
    /// <summary>Mano išlaidos (P4) su filtrais ir puslapiais po 50.</summary>
    [HttpGet]
    [Authorize(Roles = AppRoles.Staff)]
    public async Task<ExpensePage> GetMine(
        [FromQuery] ExpenseStatus? status,
        [FromQuery] int? projectId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default) =>
        await expenses.ListMineAsync(new ExpenseFilter(status, projectId, from, to, page, pageSize), ct);

    /// <summary>Visos išlaidos (P11): duomenys iš keturių lentelių. Tik buhalteris ir administratorius.</summary>
    [HttpGet("all")]
    [Authorize(Roles = AppRoles.CatalogViewers)]
    public async Task<AllExpensesPage> GetAll([FromQuery] AllExpensesFilter filter, CancellationToken ct) =>
        await allExpenses.ListAllAsync(filter, ct);

    /// <summary>Vienos išlaidos peržiūra (P6). Svetima ar neegzistuojanti išlaida – 404.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Roles = AppRoles.AnyRole)]
    public async Task<ExpenseDetailsDto> Get(int id, CancellationToken ct) => await expenses.GetAsync(id, ct);

    /// <summary>Nauja išlaida (P5; R5, R8, R13–R16). Sėkmė – 201 Created ir antraštė Location; dublikatas – 409.</summary>
    [HttpPost]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType<ExpenseDetailsDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(ExpenseRequest request, CancellationToken ct)
    {
        var created = await expenses.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }
    /// <summary>Išlaidos taisymas (P7, R1). Jei išlaidą ką tik pakeitė kitas naudotojas – 409 (R17).</summary>
    [HttpPut("{id:int}")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType<ExpenseDetailsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ExpenseDetailsDto> Update(int id, UpdateExpenseRequest request, CancellationToken ct) =>
        await expenses.UpdateAsync(id, request, ct);

    /// <summary>Trynimas (R1, R19): tik savo „Pateikta“ ar „Atmesta“ išlaida; kartu šalinami dokumentų failai.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await expenses.DeleteAsync(id, ct);
        return NoContent();
    }
}
