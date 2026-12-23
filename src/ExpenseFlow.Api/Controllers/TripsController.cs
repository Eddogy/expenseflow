using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Per diems for business trips. After submitting, a per diem is an expense like any other (see /expenses).</summary>
[Route("api/v1/trips")]
[Authorize(Roles = AppRoles.Staff)]
public sealed class TripsController(ITripService trips) : ApiControllerBase
{
    /// <summary>Countries with their official rates, and the projects.</summary>
    [HttpGet("form")]
    public Task<TripFormLookups> GetForm(CancellationToken ct) => trips.GetFormAsync(ct);

    /// <summary>How much would be paid for such a trip. Nothing is saved.</summary>
    [HttpGet("per-diem")]
    [ProducesResponseType<PerDiemDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public Task<PerDiemDto> Calculate([FromQuery] TripDates dates, CancellationToken ct) => trips.CalculateAsync(dates, ct);

    /// <summary>Submits a per diem. Days that are already in another trip are a 409.</summary>
    [HttpPost]
    [ProducesResponseType<ExpenseDetailsDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(TripRequest request, CancellationToken ct)
    {
        var created = await trips.CreateAsync(request, ct);
        return CreatedAtAction(nameof(ExpensesController.Get), "Expenses", new { id = created.Id }, created);
    }

    /// <summary>Corrects a trip; the amount is worked out again.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<ExpenseDetailsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<ExpenseDetailsDto> Update(int id, UpdateTripRequest request, CancellationToken ct) => trips.UpdateAsync(id, request, ct);
}
