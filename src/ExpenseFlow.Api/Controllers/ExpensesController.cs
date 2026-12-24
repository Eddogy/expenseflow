using System.ComponentModel.DataAnnotations;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Expenses. The role is checked here ([Authorize]), the right to a particular expense in the service (defence in depth).
/// Every action has its own list of roles, so [Authorize] is on the methods and not on the class.
/// </summary>
[Route("api/v1/expenses")]
public sealed class ExpensesController(IExpenseService expenses, IExpenseQueryService allExpenses, IExpenseSheetService sheets) : ApiControllerBase
{
    /// <summary>My expenses with filters, 50 per page. The search looks at the vendor, description, project, document no., category, number (#63) and amount (12.40).</summary>
    [HttpGet]
    [Authorize(Roles = AppRoles.Staff)]
    public async Task<ExpensePage> GetMine(
        [FromQuery] ExpenseStatus? status,
        [FromQuery] int? projectId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery, StringLength(100)] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default) =>
        await expenses.ListMineAsync(new ExpenseFilter(status, projectId, from, to, page, pageSize, search), ct);

    /// <summary>All expenses, with data from four tables. Accountant only.</summary>
    [HttpGet("all")]
    [Authorize(Roles = AppRoles.Accountant)]
    public async Task<AllExpensesPage> GetAll([FromQuery] AllExpensesFilter filter, CancellationToken ct) =>
        await allExpenses.ListAllAsync(filter, ct);

    /// <summary>One expense. Somebody else's or a missing expense is a 404.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Roles = AppRoles.AnyRole)]
    public async Task<ExpenseDetailsDto> Get(int id, CancellationToken ct) => await expenses.GetAsync(id, ct);

    /// <summary>One expense as a PDF for the archive: its data, who decided what and when, and its documents.
    /// For the same people who may open the documents.</summary>
    [HttpGet("{id:int}/pdf")]
    [Authorize(Roles = AppRoles.AnyRole)]
    [Produces("application/pdf")]
    public async Task<IActionResult> Pdf(int id, CancellationToken ct)
    {
        var file = await sheets.GetPdfAsync(id, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }

    /// <summary>A new expense. Success is 201 Created with a Location header, a duplicate is a 409.</summary>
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

    /// <summary>Corrects an expense. If another user has just changed it, the answer is a 409.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType<ExpenseDetailsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ExpenseDetailsDto> Update(int id, UpdateExpenseRequest request, CancellationToken ct) =>
        await expenses.UpdateAsync(id, request, ct);

    /// <summary>Deletes the user's own "Submitted" or "Rejected" expense together with its document files.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await expenses.DeleteAsync(id, ct);
        return NoContent();
    }

    /// <summary>Answers the manager's question about the user's own expense.</summary>
    [HttpPost("{id:int}/answer")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Answer(int id, AnswerRequest request, CancellationToken ct)
    {
        await expenses.AnswerAsync(id, request, ct);
        return NoContent();
    }

    /// <summary>Moves the user's own expense to the top of the manager's list. Possible after three days of waiting, then once in three days.</summary>
    [HttpPost("{id:int}/remind")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Remind(int id, CancellationToken ct)
    {
        await expenses.RemindAsync(id, ct);
        return NoContent();
    }
}
