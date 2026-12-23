using ExpenseFlow.TestBank.Scenarios;

namespace ExpenseFlow.TestBank.Pages;

/// <summary>For somebody who has opened the address of the bank without a payment.</summary>
public sealed class IndexModel(IEnumerable<IScenario> scenarios) : BankPage
{
    public IReadOnlyList<IScenario> Scenarios { get; } = [.. scenarios];
}
