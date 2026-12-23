using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// The talk about an expense: a question without a rejection, an answer, a reminder, and a mistake found by the accountant.
public class QuestionTests
{
    private const string Question = "Which client did you visit?";

    // ---- The question and the answer ----

    [Fact]
    public async Task Question_GivesTheTurnToTheAuthor_AndTheAnswerGivesItBack()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);

        world.LoginAs(world.Manager, AppRoles.Manager);
        await world.ApprovalService().AskAsync(expense.Id, new AskRequest($"  {Question} ", []), CancellationToken.None);

        var waiting = Assert.Single(await world.ApprovalService().GetQueueAsync(CancellationToken.None));
        Assert.True(waiting.WaitsForAnswer);
        Assert.Equal(0, (await world.DashboardService().GetAsync(CancellationToken.None)).Counts.Approvals); // nothing to decide yet

        world.LoginAs(world.Worker, AppRoles.Employee);
        var dashboard = await world.DashboardService().GetAsync(CancellationToken.None);
        Assert.Equal(1, dashboard.Counts.ToFix);
        Assert.Contains(Question, Assert.Single(dashboard.Attention).Note);
        await world.ExpenseService().AnswerAsync(expense.Id, new AnswerRequest("The port of Klaipėda"), CancellationToken.None);

        world.LoginAs(world.Manager, AppRoles.Manager);
        var answered = Assert.Single(await world.ApprovalService().GetQueueAsync(CancellationToken.None));
        Assert.False(answered.WaitsForAnswer);
        Assert.Equal("The port of Klaipėda", answered.Answer);
        Assert.Contains("Klaipėda", Assert.Single((await world.DashboardService().GetAsync(CancellationToken.None)).Attention).Note);

        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);
        Assert.Equal([MessageKind.Question, MessageKind.Answer], details.Messages.Select(m => m.Kind));
        Assert.Equal(Question, details.Messages[0].Text);
        Assert.Equal(ExpenseStatus.Submitted, details.Status); // it was never rejected
    }

    [Fact]
    public async Task Ask_AboutAnotherTeam_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.OtherManager, AppRoles.Manager);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ApprovalService().AskAsync(expense.Id, new AskRequest(Question, []), CancellationToken.None));
    }

    [Fact]
    public async Task Ask_WithoutTheManagerRole_IsForbidden()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.ApprovalService().AskAsync(expense.Id, new AskRequest(Question, []), CancellationToken.None));
    }

    [Fact]
    public async Task Answer_ByAColleague_IsNotFound_AndTheQuestionStaysOpen()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Ask(world.Manager.Id, Question, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Colleague, AppRoles.Employee);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().AnswerAsync(expense.Id, new AnswerRequest("I know"), CancellationToken.None));
        Assert.NotNull(expense.QuestionAskedAt);
    }

    [Fact]
    public async Task Answer_WithoutAQuestion_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().AnswerAsync(expense.Id, new AnswerRequest("Hello"), CancellationToken.None));
    }

    [Fact]
    public async Task Correction_AlsoAnswersTheQuestion()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Ask(world.Manager.Id, "Is the amount right?", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(60m), CancellationToken.None);

        Assert.Null(expense.QuestionAskedAt);
    }

    // ---- The reminder ----

    [Fact]
    public async Task Remind_IsPossibleAfterThreeDays_AndOnceInThreeDays()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Employee);
        var service = world.ExpenseService();

        world.Time.Advance(TimeSpan.FromDays(Expense.ReminderAfterDays) - TimeSpan.FromMinutes(1));
        Assert.False((await service.GetAsync(expense.Id, CancellationToken.None)).Permissions.CanRemind);
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.RemindAsync(expense.Id, CancellationToken.None));

        world.Time.Advance(TimeSpan.FromMinutes(1));
        Assert.True((await service.GetAsync(expense.Id, CancellationToken.None)).Permissions.CanRemind);
        await service.RemindAsync(expense.Id, CancellationToken.None);

        await Assert.ThrowsAsync<BusinessRuleException>(() => service.RemindAsync(expense.Id, CancellationToken.None)); // not twice in a row
        world.Time.Advance(TimeSpan.FromDays(Expense.ReminderAfterDays));
        await service.RemindAsync(expense.Id, CancellationToken.None);
    }

    [Fact]
    public async Task RemindedExpense_IsFirstForTheManager_AndTheExpenseItselfDoesNotChange()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Colleague, world.Details(date: TestWorld.Today.AddDays(-9))); // older, so it would be first
        var reminded = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-2)));
        world.Time.Advance(TimeSpan.FromDays(Expense.ReminderAfterDays));
        world.LoginAs(world.Worker, AppRoles.Employee);

        await world.ExpenseService().RemindAsync(reminded.Id, CancellationToken.None);

        Assert.Null(reminded.UpdatedAt); // otherwise the manager who has it open would get a conflict
        world.LoginAs(world.Manager, AppRoles.Manager);
        var attention = (await world.DashboardService().GetAsync(CancellationToken.None)).Attention;
        Assert.Equal($"a{reminded.Id}", attention[0].Key);
        Assert.StartsWith("Reminds you", attention[0].Note);
    }

    [Fact]
    public async Task Remind_WhileTheManagerWaitsForAnAnswer_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.Time.Advance(TimeSpan.FromDays(10));
        expense.Ask(world.Manager.Id, Question, world.Time.GetUtcNow().UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().RemindAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task CorrectedExpense_StartsWaitingAgain()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.Time.Advance(TimeSpan.FromDays(4));
        expense.Remind(world.Worker.Id, world.Time.GetUtcNow().UtcDateTime);
        expense.Reject(world.Manager.Id, "Wrong project", world.Time.GetUtcNow().UtcDateTime);
        world.Db.SaveChanges();
        world.Time.Advance(TimeSpan.FromDays(1));
        world.LoginAs(world.Worker, AppRoles.Employee);

        await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(), CancellationToken.None);

        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);
        Assert.Equal(world.Time.GetUtcNow().UtcDateTime, details.SubmittedAt);
        Assert.Null(details.RemindedAt); // the old reminder belongs to the first wait
        Assert.False(details.Permissions.CanRemind);
    }

    // ---- Sent back by the accountant ----

    private static Expense Approved(TestWorld world, Employee author)
    {
        var expense = world.AddExpense(author);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        return expense;
    }

    [Fact]
    public async Task SendBack_ReturnsAnApprovedExpenseToItsAuthor_WhoCanCorrectButNotDeleteIt()
    {
        using var world = new TestWorld();
        var expense = Approved(world, world.Worker);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        Assert.True((await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None)).Permissions.CanSendBack);

        await world.PaymentService().SendBackAsync(expense.Id, new RejectRequest("The VAT on the document is different", []), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Rejected, expense.Status);
        world.LoginAs(world.Worker, AppRoles.Employee);
        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);
        Assert.True(details.Permissions.CanEdit);
        Assert.False(details.Permissions.CanDelete); // it was approved once, so it stays in the records
        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task SendBack_WhileTheMoneyIsOnTheWay_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world, world.Worker);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        await world.PaymentOrderService().StartAsync(new StartPaymentRequest(PaymentChannel.Bank, [new(expense.Id, [])]), CancellationToken.None);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().SendBackAsync(expense.Id, new RejectRequest("Wrong project", []), CancellationToken.None));
        Assert.Equal(ExpenseStatus.Approved, expense.Status);
    }

    [Fact]
    public async Task SendBack_OwnExpense_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world, world.Accountant);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().SendBackAsync(expense.Id, new RejectRequest("Wrong project", []), CancellationToken.None));
    }

    [Fact]
    public async Task SendBack_ByAManager_IsForbidden()
    {
        using var world = new TestWorld();
        var expense = Approved(world, world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().SendBackAsync(expense.Id, new RejectRequest("Wrong project", []), CancellationToken.None));
    }
}
