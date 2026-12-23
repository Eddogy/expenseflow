using System.Text.Json.Serialization;

namespace ExpenseFlow.TestBank.Api;

// What programs send and get. The names are from the standard, so they do not match the names used inside.

public sealed record BulkPaymentRequest(
    string? PaymentInformationId,
    string? DebtorName,
    AccountReference? DebtorAccount,
    IReadOnlyList<SinglePayment>? Payments);

public sealed record SinglePayment(
    string? EndToEndIdentification,
    MoneyAmount? InstructedAmount,
    string? CreditorName,
    AccountReference? CreditorAccount,
    string? RemittanceInformationUnstructured);

public sealed record AccountReference(string? Iban);

public sealed record MoneyAmount(string? Currency, string? Amount);

public sealed record BulkPaymentCreated(string TransactionStatus, string PaymentId, [property: JsonPropertyName("_links")] PaymentLinks Links);

public sealed record PaymentLinks(Link ScaRedirect, Link Status);

public sealed record Link(string Href);

public sealed record BulkPaymentStatus(string TransactionStatus, IReadOnlyList<TransferStatus> Payments);

public sealed record TransferStatus(string EndToEndIdentification, string TransactionStatus, string? ReasonCode, string? BankReference);

public sealed record BankProblem(IReadOnlyList<BankMessage> TppMessages);

public sealed record BankMessage(string Category, string Code, string Text);
