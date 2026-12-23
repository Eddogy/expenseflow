using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Payments. The accountant and managers may enter here. Managers only because the director (a manager without a manager)
/// pays the accountants' expenses; the service checks that it really is the director (an ordinary manager gets a 403).
/// </summary>
[Route("api/v1/payments")]
[Authorize(Roles = AppRoles.Accountant + "," + AppRoles.Manager)]
public sealed class PaymentsController(IPaymentService payments) : ApiControllerBase
{
    /// <summary>Approved expenses waiting for payment (the accountant sees the full IBAN, the director a masked one).</summary>
    [HttpGet]
    public async Task<IReadOnlyList<PaymentItem>> GetApproved(CancellationToken ct) => await payments.GetApprovedAsync(ct);

    /// <summary>
    /// Pays several expenses through the bank: the system sends the transfers and writes in the payment numbers itself.
    /// The answer is always 200 with a result for each expense, because some may be paid and some refused.
    /// </summary>
    [HttpPost("batch")]
    [ProducesResponseType<BatchPaymentResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<BatchPaymentResult> PayBatch(BatchPaymentRequest request, CancellationToken ct) =>
        await payments.PayBatchAsync(request, ct);

    /// <summary>Marks an expense as paid with a payment number typed by hand, for payments made outside the system.</summary>
    [HttpPost("{expenseId:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> MarkPaid(int expenseId, PaymentRequest request, CancellationToken ct)
    {
        await payments.MarkPaidAsync(expenseId, request, ct);
        return NoContent();
    }
}
