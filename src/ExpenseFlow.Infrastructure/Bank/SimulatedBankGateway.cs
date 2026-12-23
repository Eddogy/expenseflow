using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>
/// A pretend bank: no money moves, but it behaves like one. It checks the account and the amount, gives accepted
/// transfers a number, and answers a repeated order with the first answer. A real bank needs a contract and a licence.
/// </summary>
public sealed class SimulatedBankGateway(TimeProvider time) : IBankGateway
{
    // No look-alikes (O and 0, I and 1), so the number can be read out loud
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    // The bank's memory of orders it has already answered
    private readonly ConcurrentDictionary<string, TransferAnswer> _answers = new();

    public Task<TransferAnswer> SendAsync(TransferOrder order, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        return Task.FromResult(_answers.GetOrAdd(order.EndToEndId, _ => Decide(order)));
    }

    private TransferAnswer Decide(TransferOrder order)
    {
        if (string.IsNullOrWhiteSpace(order.BeneficiaryName))
        {
            return TransferAnswer.Rejected("The bank refused the payment: the recipient is missing.");
        }

        if (order.Amount <= 0)
        {
            return TransferAnswer.Rejected("The bank refused the payment: the amount must be above zero.");
        }

        // A bank checks the IBAN itself; old records may still hold a wrong one
        if (!IbanValidator.IsValid(order.BeneficiaryIban))
        {
            return TransferAnswer.Rejected("The bank refused the payment: the recipient's IBAN is not valid.");
        }

        // For example BNK-20261204-K7P2QX; cryptographic randomness, so numbers cannot be guessed
        var date = LtTime.Today(time).ToString("yyyyMMdd", CultureInfo.InvariantCulture);
        return TransferAnswer.Ok($"BNK-{date}-{RandomNumberGenerator.GetString(Alphabet, 6)}");
    }
}
