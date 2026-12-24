using ExpenseFlow.TestBank.Payments;

namespace ExpenseFlow.TestBank.Scenarios;

/// <summary>
/// How the bank behaves after the payment is confirmed. The tester picks one on the page of the bank; the tests use
/// the same classes. A scenario keeps no state: the same question always gets the same answer.
/// </summary>
public interface IScenario
{
    /// <summary>The value of the choice in the form.</summary>
    string Key { get; }

    /// <summary>The codes the client will get, shown next to the name.</summary>
    string Codes { get; }

    BankText Title { get; }
    BankText Explanation { get; }

    /// <summary>The answer about one transfer of the payment, which may change as time passes.</summary>
    ScenarioAnswer Answer(int index, TimeSpan sinceConfirmed);

    /// <summary>Does the bank keep silent right now?</summary>
    bool IsSilent(TimeSpan sinceConfirmed) => false;
}

public sealed record ScenarioAnswer(string Status, string? Reason = null)
{
    public static readonly ScenarioAnswer Paid = new(PaymentStatus.Paid);
    public static readonly ScenarioAnswer Pending = new(PaymentStatus.Pending);
    public static ScenarioAnswer Refused(string reason) => new(PaymentStatus.Rejected, reason);
}
