using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Approval by a manager. The role is checked here, the right to approve THIS expense in the service.</summary>
[Route("api/v1/approvals")]
[Authorize(Roles = AppRoles.Manager)]
public sealed class ApprovalsController(IApprovalService approvals) : ApiControllerBase
{
    /// <summary>The approval queue with warnings: submitted expenses of the manager's team and of employees without an active manager.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<ApprovalQueueItem>> GetQueue(CancellationToken ct) => await approvals.GetQueueAsync(ct);

    /// <summary>Approve: the expense needs a document, must not be the manager's own, and must be the version the manager saw.</summary>
    [HttpPost("{expenseId:int}/approve")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Approve(int expenseId, ApproveRequest request, CancellationToken ct)
    {
        await approvals.ApproveAsync(expenseId, request, ct);
        return NoContent();
    }

    /// <summary>Reject with a comment, which is required.</summary>
    [HttpPost("{expenseId:int}/reject")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Reject(int expenseId, RejectRequest request, CancellationToken ct)
    {
        await approvals.RejectAsync(expenseId, request, ct);
        return NoContent();
    }

    /// <summary>Ask the author something without rejecting: until the answer the expense waits for the author.</summary>
    [HttpPost("{expenseId:int}/ask")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Ask(int expenseId, AskRequest request, CancellationToken ct)
    {
        await approvals.AskAsync(expenseId, request, ct);
        return NoContent();
    }
}
