using System.Globalization;
using ExpenseFlow.TestBank.Payments;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.TestBank.Api;

/// <summary>
/// The door for programs. Addresses, field names and codes follow the "Berlin Group" standard (NextGenPSD2), which most
/// banks in Europe use. One addition: the status also tells the result of every single transfer.
/// </summary>
public static class PaymentApi
{
    private const string Path = "/v1/bulk-payments/sepa-credit-transfers";
    private const int MaxTransfers = 50;

    public static void MapPaymentApi(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup(Path).AddEndpointFilter<ApiKeyFilter>().DisableAntiforgery();
        api.MapPost("/", Create);
        api.MapGet("/{paymentId}/status", GetStatus);
        api.MapDelete("/{paymentId}", Cancel);
    }

    /// <summary>Writes the payment down and returns the link where a person confirms it. No money moves yet.</summary>
    private static IResult Create(BulkPaymentRequest body, HttpRequest http, PaymentBook book, IOptions<BankOptions> options)
    {
        if (Read(body, http, book) is not { } request)
        {
            return Problem(StatusCodes.Status400BadRequest, "FORMAT_ERROR", "The payment is not filled in correctly.");
        }

        var payment = book.Register(request);
        var confirmUrl = new Uri($"{options.Value.PublicUrl.TrimEnd('/')}/pay/{payment.Id}?lang={payment.Request.Language}");
        return Results.Created($"{Path}/{payment.Id}/status", new BulkPaymentCreated(PaymentStatus.Received, payment.Id,
            new PaymentLinks(new Link(confirmUrl.ToString()), new Link($"{Path}/{payment.Id}/status"))));
    }

    private static IResult GetStatus(string paymentId, PaymentBook book, TimeProvider time)
    {
        var now = time.GetUtcNow();
        if (book.Find(paymentId) is not { } payment)
        {
            return Problem(StatusCodes.Status404NotFound, "RESOURCE_UNKNOWN", "There is no such payment.");
        }

        if (payment.IsSilent(now))
        {
            return Problem(StatusCodes.Status503ServiceUnavailable, "SERVICE_UNAVAILABLE", "The bank is not answering at the moment.");
        }

        var reports = payment.Report(now);
        return Results.Ok(new BulkPaymentStatus(Payment.GroupStatus(reports),
            [.. reports.Select(r => new TransferStatus(r.EndToEndId, r.Status, r.Reason, r.Reference))]));
    }

    private static IResult Cancel(string paymentId, PaymentBook book) => book.Find(paymentId) switch
    {
        null => Problem(StatusCodes.Status404NotFound, "RESOURCE_UNKNOWN", "There is no such payment."),
        var payment when payment.Cancel() => Results.NoContent(),
        _ => Problem(StatusCodes.Status405MethodNotAllowed, "CANCELLATION_INVALID", "The payment is already confirmed."),
    };

    /// <summary>Null if anything is missing: a bank does not guess.</summary>
    private static PaymentRequest? Read(BulkPaymentRequest body, HttpRequest http, PaymentBook book)
    {
        if (!Uri.TryCreate(http.Headers["TPP-Redirect-URI"], UriKind.Absolute, out var returnUrl) ||
            returnUrl.Scheme is not ("http" or "https") ||
            string.IsNullOrWhiteSpace(body.PaymentInformationId) || body.PaymentInformationId.Length > 35 ||
            string.IsNullOrWhiteSpace(body.DebtorName) || !Iban.IsValid(body.DebtorAccount?.Iban ?? string.Empty) ||
            body.Payments is not { Count: > 0 and <= MaxTransfers })
        {
            return null;
        }

        var transfers = new List<Transfer>();
        foreach (var p in body.Payments)
        {
            // Amounts are text in the standard ("12.40"), so that no program rounds them on the way
            var isAmount = decimal.TryParse(p.InstructedAmount?.Amount, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount);
            if (!isAmount || amount <= 0 || decimal.Round(amount, 2) != amount || p.InstructedAmount?.Currency != "EUR" ||
                string.IsNullOrWhiteSpace(p.EndToEndIdentification) || p.EndToEndIdentification.Length > 35 ||
                string.IsNullOrWhiteSpace(p.CreditorName) || string.IsNullOrWhiteSpace(p.CreditorAccount?.Iban))
            {
                return null;
            }

            transfers.Add(new Transfer(p.EndToEndIdentification, p.CreditorName, p.CreditorAccount.Iban, amount,
                p.RemittanceInformationUnstructured ?? string.Empty, book.NewReference()));
        }

        return new PaymentRequest(body.PaymentInformationId, body.DebtorName, body.DebtorAccount!.Iban!, returnUrl,
            BankText.Language(http.Headers.AcceptLanguage), transfers);
    }

    internal static IResult Problem(int status, string code, string text) =>
        Results.Json(new BankProblem([new BankMessage("ERROR", code, text)]), statusCode: status);
}
