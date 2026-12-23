using ExpenseFlow.TestBank.Scenarios;

namespace ExpenseFlow.TestBank.Payments;

/// <summary>What the client asks for: one payer, up to 50 recipients, one confirmation.</summary>
public sealed record PaymentRequest(string MessageId, string PayerName, string PayerIban, Uri ReturnUrl, string Language, IReadOnlyList<Transfer> Transfers);

/// <summary>One recipient. EndToEndId is the client's own number, Reference is the number the bank gives.</summary>
public sealed record Transfer(string EndToEndId, string Name, string Iban, decimal Amount, string Purpose, string Reference);

public sealed record TransferReport(string EndToEndId, string Status, string? Reason, string? Reference);

/// <summary>
/// A payment in the bank. It is confirmed or cancelled only once, and it never changes its mind after that:
/// the answer depends on nothing but the chosen scenario and the time since confirming.
/// </summary>
public sealed class Payment(string id, PaymentRequest request, DateTimeOffset receivedAt)
{
    /// <summary>A link nobody has used for this long stops working.</summary>
    public static readonly TimeSpan LinkLifetime = TimeSpan.FromMinutes(30);

    private readonly Lock _gate = new(); // two clicks at the same moment
    private IScenario? _scenario;
    private DateTimeOffset _confirmedAt;
    private bool _cancelled;

    public string Id { get; } = id;
    public PaymentRequest Request { get; } = request;
    public DateTimeOffset ReceivedAt { get; } = receivedAt;
    public decimal Total => Request.Transfers.Sum(t => t.Amount);

    /// <summary>Can it still be confirmed or cancelled?</summary>
    public bool IsOpen(DateTimeOffset now)
    {
        lock (_gate)
        {
            return IsOpenCore(now);
        }
    }

    /// <summary>False if somebody has already decided or the link is too old.</summary>
    public bool Confirm(IScenario scenario, DateTimeOffset now)
    {
        lock (_gate)
        {
            if (!IsOpenCore(now))
            {
                return false;
            }

            (_scenario, _confirmedAt) = (scenario, now);
            return true;
        }
    }

    /// <summary>True also when it was cancelled before, so that asking twice does no harm. A confirmed one cannot be cancelled.</summary>
    public bool Cancel()
    {
        lock (_gate)
        {
            _cancelled |= _scenario is null;
            return _cancelled;
        }
    }

    /// <summary>The bank keeps silent for some time in one of the scenarios.</summary>
    public bool IsSilent(DateTimeOffset now)
    {
        lock (_gate)
        {
            return _scenario?.IsSilent(now - _confirmedAt) ?? false;
        }
    }

    public IReadOnlyList<TransferReport> Report(DateTimeOffset now)
    {
        lock (_gate)
        {
            return [.. Request.Transfers.Select((transfer, index) => Report(transfer, index, now))];
        }
    }

    /// <summary>One code for the whole group, worked out from the codes of its transfers.</summary>
    public static string GroupStatus(IReadOnlyList<TransferReport> reports)
    {
        var codes = reports.Select(r => r.Status).Distinct().ToList();
        return codes switch
        {
            [var only] => only,
            _ when codes.Contains(PaymentStatus.Pending) => PaymentStatus.Pending,
            _ => PaymentStatus.PartlyPaid,
        };
    }

    private bool IsOpenCore(DateTimeOffset now) => _scenario is null && !_cancelled && now - ReceivedAt < LinkLifetime;

    private TransferReport Report(Transfer transfer, int index, DateTimeOffset now)
    {
        if (_scenario is null)
        {
            // A forgotten payment counts as cancelled: the link no longer works, so nobody can confirm it
            var code = IsOpenCore(now) ? PaymentStatus.Received : PaymentStatus.Cancelled;
            return new TransferReport(transfer.EndToEndId, code, null, null);
        }

        // No scenario can pay into an account that does not exist
        var answer = Iban.IsValid(transfer.Iban) ? _scenario.Answer(index, now - _confirmedAt) : ScenarioAnswer.Refused(RejectReason.WrongAccount);
        return new TransferReport(transfer.EndToEndId, answer.Status, answer.Reason, answer.Status == PaymentStatus.Paid ? transfer.Reference : null);
    }
}
