using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>For a company without a link to a bank. Orders sent while there still was one stay open: a person decides about them.</summary>
public sealed class NoBankGateway : IBankGateway
{
    public bool IsConnected => false;

    public Task<BankPayment> StartAsync(BankOrder order, CancellationToken ct = default) =>
        throw new BankUnavailableException("No bank is set up.");

    public Task<IReadOnlyList<TransferAnswer>> AskAsync(string bankPaymentId, CancellationToken ct = default) =>
        throw new BankPaymentUnknownException(bankPaymentId);

    public Task<bool> CancelAsync(string bankPaymentId, CancellationToken ct = default) =>
        throw new BankPaymentUnknownException(bankPaymentId);
}
