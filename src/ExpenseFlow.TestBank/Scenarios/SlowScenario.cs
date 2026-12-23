namespace ExpenseFlow.TestBank.Scenarios;

/// <summary>The bank accepts the payment but carries it out later, like an ordinary SEPA transfer sent in the evening.</summary>
public sealed class SlowScenario : IScenario
{
    public static readonly TimeSpan Duration = TimeSpan.FromSeconds(20);

    public string Key => "slow";
    public string Codes => "PDNG → ACSC";
    public BankText Title => new("Take your time", "Neskubėti");
    public BankText Explanation => new("The bank works on it for 20 seconds, then pays.", "Bankas dirba 20 sekundžių, tada sumoka.");

    public ScenarioAnswer Answer(int index, TimeSpan sinceConfirmed) =>
        sinceConfirmed < Duration ? ScenarioAnswer.Pending : ScenarioAnswer.Paid;
}
