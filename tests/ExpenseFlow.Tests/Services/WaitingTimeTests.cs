using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// "The money usually comes back in 6 days": the middle value of the expenses paid lately.
public class WaitingTimeTests
{
    private static readonly DateTime Now = TestWorld.Now.UtcDateTime;

    /// <summary>Handed in the given number of days ago, decided and paid after that many days.</summary>
    private static Expense Paid(TestWorld world, int daysAgo, int decidedAfter, int paidAfter, bool card = false)
    {
        var start = Now.AddDays(-daysAgo);
        var expense = world.AddExpense(details: world.Details(receipt: Guid.NewGuid().ToString("N")[..10]) with { CompanyCard = card });
        world.Db.Entry(expense).Property(e => e.SubmittedAt).CurrentValue = start;
        expense.CreatedAt = start;
        expense.Approve(world.Manager.Id, null, start.AddDays(decidedAfter));
        if (!card)
        {
            expense.MarkPaid(world.Accountant.Id, "PAV-1", start.AddDays(decidedAfter + paidAfter));
        }

        world.Db.SaveChanges();
        return expense;
    }

    private static Task<WaitingTimesDto> AskAsync(TestWorld world, Employee who, params string[] roles)
    {
        world.LoginAs(who, roles);
        return new WaitingTimeService(world.Db, world.User, world.Time).GetAsync(CancellationToken.None);
    }

    [Fact]
    public async Task Usual_IsTheMiddleValue_SoOneForgottenExpenseDoesNotChangeIt()
    {
        using var world = new TestWorld();
        foreach (var (decided, paid) in new[] { (1, 2), (2, 3), (2, 4), (3, 4), (30, 25) })
        {
            Paid(world, daysAgo: 60, decided, paid);
        }

        var times = await AskAsync(world, world.Worker, AppRoles.Employee);

        Assert.Equal(new WaitingTimesDto(6, 2, 4, null), times);
    }

    [Fact]
    public async Task TooFewExpenses_SayNothing()
    {
        using var world = new TestWorld();
        for (var i = 0; i < 4; i++)
        {
            Paid(world, 20, 1, 1);
        }

        Assert.Equal(new WaitingTimesDto(null, null, null, null), await AskAsync(world, world.Worker, AppRoles.Employee));
    }

    [Fact]
    public async Task OldExpenses_AndThoseOfTheCompanyCard_AreNotCounted()
    {
        using var world = new TestWorld();
        for (var i = 0; i < 5; i++)
        {
            Paid(world, daysAgo: 200, 1, 1);
            Paid(world, daysAgo: 20, 1, 0, card: true); // paid at once, so it would make the wait look shorter
        }

        Assert.Null((await AskAsync(world, world.Worker, AppRoles.Employee)).MoneyBackDays);
    }

    [Fact]
    public async Task OnlyAManager_LearnsTheOwnSpeed()
    {
        using var world = new TestWorld();
        for (var i = 0; i < 5; i++)
        {
            Paid(world, 20, 3, 1);
        }

        Assert.Equal(3, (await AskAsync(world, world.Manager, AppRoles.Manager)).MyDecisionDays);
        Assert.Null((await AskAsync(world, world.OtherManager, AppRoles.Manager)).MyDecisionDays); // decided nothing yet
        Assert.Null((await AskAsync(world, world.Accountant, AppRoles.Accountant)).MyDecisionDays);
    }
}
