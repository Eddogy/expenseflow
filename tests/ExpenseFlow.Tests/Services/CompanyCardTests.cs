using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// An expense paid with the bank card of the company: the manager decides about it like about any other, but nobody is paid back.
public class CompanyCardTests
{
    private static Expense WithCard(TestWorld world, Employee? author = null, string receipt = "CK-0001", decimal amount = 50m) =>
        world.AddExpense(author, world.Details(amount, receipt: receipt) with { CompanyCard = true });

    private static Expense Approved(TestWorld world, Expense expense)
    {
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        return expense;
    }

    [Fact]
    public async Task Approving_IsTheLastStep_AndThereIsNobodyToPay()
    {
        using var world = new TestWorld();
        var expense = WithCard(world);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await world.ApprovalService().ApproveAsync(expense.Id, new ApproveRequest(null, []), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Paid, expense.Status);
        Assert.Equal(TestWorld.Now.UtcDateTime, expense.PaidAt);
        Assert.Null(expense.PaymentReference);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        Assert.Empty(await world.PaymentService().GetApprovedAsync(CancellationToken.None));
        Assert.False((await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None)).Permissions.CanPay);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, new PaymentRequest("PAV-1", []), CancellationToken.None));
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentOrderService().StartAsync(new StartPaymentRequest(PaymentChannel.File, [new(expense.Id, [])]), CancellationToken.None));
    }

    [Fact]
    public void Approving_StillNeedsADocument()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(details: world.Details() with { CompanyCard = true }, withReceipt: false);

        Assert.Throws<BusinessRuleException>(() => expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime));
        Assert.Equal(ExpenseStatus.Submitted, expense.Status);
    }

    // "I paid it myself after all": the accountant finds it, the author corrects it, and only then the money is owed
    [Fact]
    public async Task AWrongMark_GoesBackToTheAuthor_AndThenTheMoneyIsOwed()
    {
        using var world = new TestWorld();
        var expense = Approved(world, WithCard(world));
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        Assert.True((await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None)).Permissions.CanSendBack);

        await world.PaymentService().SendBackAsync(expense.Id, new RejectRequest("This is not in the statement of the card", []), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Rejected, expense.Status);
        Assert.Null(expense.PaidAt);

        world.LoginAs(world.Worker, AppRoles.Employee);
        await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(), CancellationToken.None);
        Approved(world, expense);

        Assert.Equal(ExpenseStatus.Approved, expense.Status);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        Assert.Single(await world.PaymentService().GetApprovedAsync(CancellationToken.None));
    }

    [Fact]
    public async Task AnExpenseThatWasPaidBack_CannotBeSentBack()
    {
        using var world = new TestWorld();
        var expense = Approved(world, world.AddExpense());
        expense.MarkPaid(world.Accountant.Id, "PAV-1", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().SendBackAsync(expense.Id, new RejectRequest("Wrong project", []), CancellationToken.None));
    }

    [Fact]
    public async Task HomePage_CountsTheExpense_ButTheCompanyDoesNotOweIt()
    {
        using var world = new TestWorld();
        WithCard(world, amount: 200m);
        world.AddExpense(details: world.Details(30m, receipt: "CK-2"));
        world.LoginAs(world.Worker, AppRoles.Employee);

        var submitted = (await world.DashboardService().GetAsync(CancellationToken.None)).MyExpenses.Single(s => s.Status == ExpenseStatus.Submitted);

        Assert.Equal(2, submitted.Count);
        Assert.Equal(30m, submitted.Sum);
    }

    [Fact]
    public async Task HomePageOfTheAccountant_CountsOnlyWhatWasPaidBack()
    {
        using var world = new TestWorld();
        Approved(world, WithCard(world, amount: 200m));
        Approved(world, world.AddExpense(details: world.Details(30m, receipt: "CK-2"))).MarkPaid(world.Accountant.Id, "PAV-1", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var accountant = (await world.DashboardService().GetAsync(CancellationToken.None)).Accountant!;

        Assert.Equal((1, 30m), (accountant.PaidCount, accountant.PaidAmount));
    }

    [Fact]
    public async Task MonthlyReport_HasIt_AndSaysHowMuchWentThroughTheCard()
    {
        using var world = new TestWorld();
        Approved(world, WithCard(world, amount: 200m));
        Approved(world, world.AddExpense(details: world.Details(30m, receipt: "CK-2")));
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var report = await world.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal(230m, report.TotalAmount);
        Assert.Equal(200m, report.TotalCompanyCard);
        Assert.Single(report.Rows, r => r.CompanyCard);
    }

    [Fact]
    public async Task TheMarkInTheAuditLog_IsWrittenInWords()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        world.LoginAs(world.Worker, AppRoles.Employee);
        var request = world.UpdateRequest();

        await world.ExpenseService().UpdateAsync(expense.Id, request with { Expense = request.Expense with { CompanyCard = true } }, CancellationToken.None);

        var entry = world.Db.AuditLogs.OrderBy(a => a.Id).Last();
        Assert.Contains("Paid with the company's bank card", LocalizedText.Read(entry.Details, entry.DetailsArgs));
    }
}
