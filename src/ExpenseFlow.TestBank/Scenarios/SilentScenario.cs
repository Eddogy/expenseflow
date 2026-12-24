namespace ExpenseFlow.TestBank.Scenarios;

/// <summary>The payment goes through, but the bank does not answer questions about it for a while.</summary>
public sealed class SilentScenario : IScenario
{
    public static readonly TimeSpan Duration = TimeSpan.FromSeconds(20);

    public string Key => "silent";
    public string Codes => "503 → ACSC";
    public BankText Title => new("Stop answering", "Neatsiliepti");
    public BankText Explanation => new("Pays, but tells nobody for 20 seconds.", "Sumoka, bet 20 sekundžių niekam nesako.");

    public ScenarioAnswer Answer(int index, TimeSpan sinceConfirmed) => ScenarioAnswer.Paid;

    public bool IsSilent(TimeSpan sinceConfirmed) => sinceConfirmed < Duration;
}
