using ExpenseFlow.TestBank.Payments;

namespace ExpenseFlow.TestBank.Scenarios;

/// <summary>The company's account is empty.</summary>
public sealed class NoMoneyScenario : IScenario
{
    public string Key => "no-money";
    public string Codes => "RJCT AM04";
    public BankText Title => new("Refuse all: not enough money", "Atmesti visus: trūksta pinigų");
    public BankText Explanation => new("Nobody is paid.", "Niekam nesumokama.");

    public ScenarioAnswer Answer(int index, TimeSpan sinceConfirmed) => ScenarioAnswer.Refused(RejectReason.NotEnoughMoney);
}
