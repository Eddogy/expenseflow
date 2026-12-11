using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Apmokėjimai (P12; UC7). Čia įleidžiami buhalteris ir vadovas: vadovas reikalingas tik todėl, kad direktorius (vadovas be
/// savo vadovo) apmoka buhalterių išlaidas; ar žmogus tikrai direktorius, tikrina servisas (paprastam vadovui – 403).
/// </summary>
[Route("api/v1/payments")]
[Authorize(Roles = AppRoles.Buhalteris + "," + AppRoles.Vadovas)]
public sealed class PaymentsController(IPaymentService payments) : ApiControllerBase
{
    /// <summary>Patvirtintos išlaidos, laukiančios apmokėjimo (su IBAN: buhalteriui pilnu, direktoriui maskuotu).</summary>
    [HttpGet]
    public async Task<IReadOnlyList<PaymentItem>> GetApproved(CancellationToken ct) => await payments.GetApprovedAsync(ct);

    /// <summary>
    /// Apmokėti kelias išlaidas per banką (R7, R11, R17): sistema pati siunčia pavedimus ir įrašo banko mokėjimo numerius.
    /// Atsakymas visada 200 su kiekvienos išlaidos rezultatu – dalis gali būti apmokėta, dalis atmesta.
    /// </summary>
    [HttpPost("batch")]
    [ProducesResponseType<BatchPaymentResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<BatchPaymentResult> PayBatch(BatchPaymentRequest request, CancellationToken ct) =>
        await payments.PayBatchAsync(request, ct);

    /// <summary>Pažymėti apmokėta ranka, įrašant mokėjimo numerį (R7, R11, R17) – kai mokėta ne per sistemą.</summary>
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
