using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;

namespace ExpenseFlow.TestBank.Payments;

/// <summary>All payments of the bank, in memory: a restart forgets them. That is enough for trying things out.</summary>
public sealed class PaymentBook(TimeProvider time)
{
    // No look-alikes (O and 0, I and 1), so that a number can be read out loud
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static readonly TimeSpan KeepFor = TimeSpan.FromDays(1);
    // The date in the number is the one on the wall: after midnight in Vilnius it is still yesterday in UTC
    private static readonly TimeZoneInfo Vilnius = TimeZoneInfo.FindSystemTimeZoneById("Europe/Vilnius");

    private readonly ConcurrentDictionary<string, Payment> _payments = new();
    private readonly ConcurrentDictionary<string, string> _idByMessage = new();

    public Payment? Find(string id) => _payments.GetValueOrDefault(id);

    /// <summary>The same MessageId again returns the first payment, so a repeated request never pays twice.</summary>
    public Payment Register(PaymentRequest request)
    {
        ForgetOldOnes();
        var id = _idByMessage.GetOrAdd(request.MessageId, _ => RandomNumberGenerator.GetHexString(32, lowercase: true));
        return _payments.GetOrAdd(id, _ => new Payment(id, request, time.GetUtcNow()));
    }

    /// <summary>For example BNK-20261204-K7P2QX.</summary>
    public string NewReference() =>
        $"BNK-{TimeZoneInfo.ConvertTime(time.GetUtcNow(), Vilnius).ToString("yyyyMMdd", CultureInfo.InvariantCulture)}-{RandomNumberGenerator.GetString(Alphabet, 6)}";

    private void ForgetOldOnes()
    {
        foreach (var old in _payments.Values.Where(p => time.GetUtcNow() - p.ReceivedAt > KeepFor))
        {
            _payments.TryRemove(old.Id, out _);
            _idByMessage.TryRemove(old.Request.MessageId, out _);
        }
    }
}
