using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>
/// Talks to the test bank (ExpenseFlow.TestBank) over HTTP. Addresses, fields and codes are those of the "Berlin Group" standard,
/// so a real bank that follows it would mostly need its own keys and certificates here.
/// </summary>
public sealed class TestBankGateway(
    HttpClient http, IOptions<BankOptions> bank, IOptions<CompanyOptions> company, ILogger<TestBankGateway> logger) : IBankGateway
{
    private const string Payments = "v1/bulk-payments/sepa-credit-transfers";

    public bool IsConnected => true;

    public async Task<BankPayment> StartAsync(BankOrder order, CancellationToken ct = default)
    {
        var body = new NewPayment(order.Number, company.Value.Name, new Account(company.Value.Iban),
            [.. order.Lines.Select(l => new NewTransfer(
                // Amounts are text in the standard, so that no program rounds them on the way
                l.EndToEndId, new Money("EUR", l.Amount.ToString("0.00", CultureInfo.InvariantCulture)), l.Name, new Account(l.Iban), l.Purpose))]);
        using var request = new HttpRequestMessage(HttpMethod.Post, Payments) { Content = JsonContent.Create(body) };
        request.Headers.Add("TPP-Redirect-URI", bank.Value.ReturnUrl.TrimEnd('/') + "/" + order.OrderId.ToString(CultureInfo.InvariantCulture));
        request.Headers.AcceptLanguage.ParseAdd(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName);

        using var response = await SendAsync(request, ct);
        if (response.StatusCode != HttpStatusCode.Created)
        {
            throw Refused(response);
        }

        var created = await ReadAsync<PaymentCreated>(response, ct);
        // The browser is sent to this address, so nothing but a web page may be there (not "javascript:")
        return !string.IsNullOrWhiteSpace(created.PaymentId) &&
            Uri.TryCreate(created.Links?.ScaRedirect?.Href, UriKind.Absolute, out var confirm) && confirm.Scheme is "http" or "https"
            ? new BankPayment(created.PaymentId, confirm.ToString())
            : throw new BankUnavailableException("The bank gave no link for confirming the payment.");
    }

    public async Task<IReadOnlyList<TransferAnswer>> AskAsync(string bankPaymentId, CancellationToken ct = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"{Payments}/{Uri.EscapeDataString(bankPaymentId)}/status");
        using var response = await SendAsync(request, ct);
        switch (response.StatusCode)
        {
            case HttpStatusCode.OK:
                var status = await ReadAsync<PaymentStatus>(response, ct);
                return [.. (status.Payments ?? []).Select(Translate)];
            case HttpStatusCode.NotFound:
                throw new BankPaymentUnknownException(bankPaymentId);
            default:
                throw Refused(response);
        }
    }

    public async Task<bool> CancelAsync(string bankPaymentId, CancellationToken ct = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"{Payments}/{Uri.EscapeDataString(bankPaymentId)}");
        using var response = await SendAsync(request, ct);
        return response.StatusCode switch
        {
            HttpStatusCode.NoContent => true,
            HttpStatusCode.MethodNotAllowed => false, // confirmed already
            HttpStatusCode.NotFound => throw new BankPaymentUnknownException(bankPaymentId),
            _ => throw Refused(response),
        };
    }

    /// <summary>Codes of ISO 20022, the common language of banks. An unknown one means the bank has not finished yet.</summary>
    private static TransferAnswer Translate(TransferState t) => new(t.EndToEndIdentification, t.TransactionStatus switch
    {
        "RCVD" => TransferAnswerKind.NotConfirmed,
        "ACSC" => TransferAnswerKind.Paid,
        "RJCT" => TransferAnswerKind.Refused,
        "CANC" => TransferAnswerKind.Cancelled,
        _ => TransferAnswerKind.Processing,
    }, t.BankReference, t.TransactionStatus == "RJCT" ? Explain(t.ReasonCode) : null);

    /// <summary>A code tells the accountant nothing, so it is turned into what to do next.</summary>
    private static LocalizedText Explain(string? code) => code switch
    {
        "AC01" => new("The bank does not know this account. Check the IBAN of the employee."),
        "AM04" => new("There is not enough money in the account of the company."),
        _ => new("The bank refused the payment."),
    };

    /// <summary>A bank that is down and one that takes too long look the same from here: no answer.</summary>
    private async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        try
        {
            return await http.SendAsync(request, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            logger.LogWarning("The bank did not answer: {Reason}", ex.Message);
            throw new BankUnavailableException("No answer.", ex);
        }
    }

    private BankUnavailableException Refused(HttpResponseMessage response)
    {
        // 4xx is our own mistake (a wrong key, a wrong company account), and only the administrator can fix it
        var level = (int)response.StatusCode < 500 ? LogLevel.Error : LogLevel.Warning;
        logger.Log(level, "The bank answered {Status} to {Method}.", (int)response.StatusCode, response.RequestMessage?.Method);
        return new BankUnavailableException($"The bank answered {(int)response.StatusCode}.");
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response, CancellationToken ct)
    {
        try
        {
            return await response.Content.ReadFromJsonAsync<T>(ct) ?? throw new BankUnavailableException("The bank sent an empty answer.");
        }
        catch (Exception ex) when (ex is JsonException or NotSupportedException)
        {
            throw new BankUnavailableException("The answer of the bank cannot be read.", ex);
        }
    }

    // The words of the standard. They stay in this file, so the rest of the program does not know them.
    private sealed record NewPayment(string PaymentInformationId, string DebtorName, Account DebtorAccount, IReadOnlyList<NewTransfer> Payments);

    private sealed record NewTransfer(
        string EndToEndIdentification, Money InstructedAmount, string CreditorName, Account CreditorAccount, string RemittanceInformationUnstructured);

    private sealed record Account(string Iban);

    private sealed record Money(string Currency, string Amount);

    private sealed record PaymentCreated(string? PaymentId, [property: JsonPropertyName("_links")] Links? Links);

    private sealed record Links(Link? ScaRedirect);

    private sealed record Link(string? Href);

    private sealed record PaymentStatus(IReadOnlyList<TransferState>? Payments);

    private sealed record TransferState(string EndToEndIdentification, string TransactionStatus, string? ReasonCode, string? BankReference);
}
