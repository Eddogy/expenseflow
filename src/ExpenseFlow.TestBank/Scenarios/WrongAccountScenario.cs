using ExpenseFlow.TestBank.Payments;

namespace ExpenseFlow.TestBank.Scenarios;

/// <summary>One account is wrong. Only the first transfer is refused, to show that the others are still paid.</summary>
public sealed class WrongAccountScenario : IScenario
{
    public string Key => "wrong-account";
    public string Codes => "RJCT AC01";
    public BankText Title => new("Refuse the first one: wrong account", "Atmesti pirmą: neteisinga sąskaita");
    public BankText Explanation => new("The others, if there are any, are paid.", "Kitiems, jei jų yra, sumokama.");

    public ScenarioAnswer Answer(int index, TimeSpan sinceConfirmed) =>
        index == 0 ? ScenarioAnswer.Refused(RejectReason.WrongAccount) : ScenarioAnswer.Paid;
}
