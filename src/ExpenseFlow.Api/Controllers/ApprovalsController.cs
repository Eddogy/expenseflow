using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Vadovo tvirtinimas (P8, P9; UC5). Vaidmuo tikrinamas čia, o teisė tvirtinti KONKRETŲ išlaidą – servise.</summary>
[Route("api/v1/approvals")]
[Authorize(Roles = AppRoles.Vadovas)]
public sealed class ApprovalsController(IApprovalService approvals) : ApiControllerBase
{
    /// <summary>Tvirtinimo eilė: pavaldinių pateiktos išlaidos (R2) ir autorių be aktyvaus vadovo (R12), su įspėjimais.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<ApprovalQueueItem>> GetQueue(CancellationToken ct) => await approvals.GetQueueAsync(ct);

    /// <summary>Patvirtinti (R3 – su dokumentu, R11 – ne savo, R17 – su RowVersion).</summary>
    [HttpPost("{expenseId:int}/approve")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Approve(int expenseId, ApproveRequest request, CancellationToken ct)
    {
        await approvals.ApproveAsync(expenseId, request, ct);
        return NoContent();
    }

    /// <summary>Atmesti su privalomu komentaru (R4).</summary>
    [HttpPost("{expenseId:int}/reject")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Reject(int expenseId, RejectRequest request, CancellationToken ct)
    {
        await approvals.RejectAsync(expenseId, request, ct);
        return NoContent();
    }
}
