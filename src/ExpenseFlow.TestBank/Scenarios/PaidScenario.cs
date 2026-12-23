namespace ExpenseFlow.TestBank.Scenarios;

/// <summary>Everything goes well.</summary>
public sealed class PaidScenario : IScenario
{
    public string Key => "paid";
    public string Codes => "ACSC";
    public BankText Title => new("Pay everyone", "Sumokėti visiems");
    public BankText Explanation => new("The money leaves at once.", "Pinigai iškeliauja iš karto.");

    public ScenarioAnswer Answer(int index, TimeSpan sinceConfirmed) => ScenarioAnswer.Paid;
}
