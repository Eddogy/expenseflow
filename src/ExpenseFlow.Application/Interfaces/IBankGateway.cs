namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// The only door to the bank. The payment rules do not know which bank stands behind it, so another bank is another class.
/// The order of things is the same everywhere: hand over the order, a person confirms it on the page of the bank, ask what happened.
/// </summary>
public interface IBankGateway
{
    /// <summary>False when the company has no link with a bank and pays with a file instead.</summary>
    bool IsConnected { get; }

    /// <summary>
    /// Hands over an order and gets the link where it is confirmed. No money moves yet, and the same number again returns the same payment.
    /// Throws <see cref="BankUnavailableException"/> when no answer came back.
    /// </summary>
    Task<BankPayment> StartAsync(BankOrder order, CancellationToken ct = default);

    /// <summary>
    /// What has happened to every transfer. Throws <see cref="BankUnavailableException"/> when the bank is silent
    /// and <see cref="BankPaymentUnknownException"/> when it has no such payment.
    /// </summary>
    Task<IReadOnlyList<TransferAnswer>> AskAsync(string bankPaymentId, CancellationToken ct = default);

    /// <summary>False if the payment is already confirmed and cannot be stopped. Throws the same as <see cref="AskAsync"/>.</summary>
    Task<bool> CancelAsync(string bankPaymentId, CancellationToken ct = default);
}

/// <summary>What the bank needs to know. OrderId only tells it where to send the person back.</summary>
public sealed record BankOrder(int OrderId, string Number, BankOrderPayer Payer, IReadOnlyList<BankOrderLine> Lines);

/// <summary>Our company. Bic is often empty: most banks find themselves from the IBAN.</summary>
public sealed record BankOrderPayer(string Name, string Iban, string Bic);

/// <summary>EndToEndId is our number that comes back on the bank statement.</summary>
public sealed record BankOrderLine(string EndToEndId, string Name, string Iban, decimal Amount, string Purpose);

public sealed record BankPayment(string Id, string ConfirmUrl);

public enum TransferAnswerKind
{
    NotConfirmed,
    Processing,
    Paid,
    Refused,
    Cancelled,
}

/// <summary>Paid with a payment number, or refused with a reason the accountant will read.</summary>
public sealed record TransferAnswer(string EndToEndId, TransferAnswerKind Kind, string? Reference = null, LocalizedText? Reason = null);

/// <summary>The bank did not answer. Whether the money moved is not known, so the order stays open.</summary>
public sealed class BankUnavailableException(string message, Exception? inner = null) : Exception(message, inner);

public sealed class BankPaymentUnknownException(string bankPaymentId) : Exception($"The bank does not know the payment {bankPaymentId}.");
