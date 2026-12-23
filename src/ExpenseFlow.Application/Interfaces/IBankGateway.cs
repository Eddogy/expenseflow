namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// The only door to the bank. The payment rules do not know which bank stands behind it, so a real one
/// can be plugged in as another class without touching them.
/// </summary>
public interface IBankGateway
{
    /// <summary>
    /// Sends one transfer. Sending the same EndToEndId again must return the first answer instead of paying twice.
    /// Throws <see cref="BankUnavailableException"/> when no answer came back.
    /// </summary>
    Task<TransferAnswer> SendAsync(TransferOrder order, CancellationToken ct = default);
}

/// <summary>What the bank needs to know. EndToEndId is our number that comes back on the bank statement.</summary>
public sealed record TransferOrder(string BeneficiaryName, string BeneficiaryIban, decimal Amount, string Description, string EndToEndId);

/// <summary>Accepted with a payment number OR rejected with a reason shown to the accountant.</summary>
public sealed record TransferAnswer(bool Accepted, string? Reference, string? RejectReason)
{
    public static TransferAnswer Ok(string reference) => new(true, reference, null);
    public static TransferAnswer Rejected(string reason) => new(false, null, reason);
}

/// <summary>The bank did not answer. We do not know whether the money moved, so the transfer stays open.</summary>
public sealed class BankUnavailableException(string message, Exception? inner = null) : Exception(message, inner);
