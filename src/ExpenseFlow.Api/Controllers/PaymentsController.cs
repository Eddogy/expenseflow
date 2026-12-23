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
public sealed class PaymentsController(IPaymentService payments, IPaymentOrderService orders) : ApiControllerBase
{
    /// <summary>Approved expenses waiting for payment (the accountant sees the full IBAN, the director a masked one).</summary>
    [HttpGet]
    public async Task<IReadOnlyList<PaymentItem>> GetApproved(CancellationToken ct) => await payments.GetApprovedAsync(ct);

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

    /// <summary>The accountant found a mistake: the approved expense goes back to its author to be corrected and approved again.</summary>
    [HttpPost("{expenseId:int}/send-back")]
    [Authorize(Roles = AppRoles.Accountant)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SendBack(int expenseId, RejectRequest request, CancellationToken ct)
    {
        await payments.SendBackAsync(expenseId, request, ct);
        return NoContent();
    }

    /// <summary>How this person can pay (through the bank, with a file) and the payment orders that are not finished yet.</summary>
    [HttpGet("orders")]
    public async Task<PaymentDesk> GetDesk(CancellationToken ct) => await orders.GetDeskAsync(ct);

    /// <summary>
    /// Starts one payment order for up to 50 expenses. Through the bank it comes back with a link where the person confirms it;
    /// no money moves before that. All or nothing: if one expense cannot be paid, no order is made.
    /// </summary>
    [HttpPost("orders")]
    [ProducesResponseType<PaymentOrderDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<PaymentOrderDto>> Start(StartPaymentRequest request, CancellationToken ct)
    {
        var order = await orders.StartAsync(request, ct);
        return CreatedAtAction(nameof(GetOrder), new { id = order.Id }, order);
    }

    /// <summary>One payment order as it is written down here; the bank is not asked.</summary>
    [HttpGet("orders/{id:int}")]
    public async Task<PaymentOrderDto> GetOrder(int id, CancellationToken ct) => await orders.GetAsync(id, ct);

    /// <summary>Asks the bank what has happened to the order and writes it down. Safe to repeat as often as needed.</summary>
    [HttpPost("orders/{id:int}/check")]
    public async Task<PaymentOrderDto> Check(int id, CancellationToken ct) => await orders.CheckAsync(id, ct);

    /// <summary>
    /// Cancels an order nobody has confirmed. If it was confirmed a moment ago, the answer shows that instead.
    /// </summary>
    [HttpPost("orders/{id:int}/cancel")]
    [ProducesResponseType<PaymentOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<PaymentOrderDto> Cancel(int id, CancellationToken ct) => await orders.CancelAsync(id, ct);

    /// <summary>A person has seen in the bank that the money left: only for a file, or when the bank does not know the order.</summary>
    [HttpPost("orders/{id:int}/paid")]
    [ProducesResponseType<PaymentOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<PaymentOrderDto> MarkOrderPaid(int id, CancellationToken ct) => await orders.MarkPaidAsync(id, ct);

    /// <summary>The SEPA file (pain.001) of an open order, ready to be uploaded to the website of the company's bank.</summary>
    [HttpGet("orders/{id:int}/file")]
    [Authorize(Roles = AppRoles.Accountant)]
    [Produces("application/xml")]
    public async Task<IActionResult> GetFile(int id, CancellationToken ct)
    {
        var file = await orders.GetFileAsync(id, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }
}
