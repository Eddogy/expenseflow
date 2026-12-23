using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Several expenses, one confirmation in the bank. The most important rule: money must never move twice, whatever breaks.
public class PaymentOrderTests
{
    private const string WorkerIban = "LT121000011101001000";

    private static Application.Entities.Expense Approved(TestWorld world, Application.Entities.Employee? author = null, decimal amount = 50m, string receipt = "CK-1")
    {
        var expense = world.AddExpense(author ?? world.Worker, world.Details(amount, receipt: receipt));
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        return expense;
    }

    /// <summary>An accountant and two approved expenses of different people.</summary>
    private static (TestWorld World, Application.Entities.Expense First, Application.Entities.Expense Second) TwoToPay()
    {
        var world = new TestWorld();
        world.Worker.Iban = WorkerIban;
        var first = Approved(world);
        var second = Approved(world, world.Colleague, 12.40m, "CK-2");
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        return (world, first, second);
    }

    private static StartPaymentRequest Request(params Application.Entities.Expense[] expenses) => Request(PaymentChannel.Bank, expenses);

    private static StartPaymentRequest Request(PaymentChannel channel, params Application.Entities.Expense[] expenses) =>
        new(channel, [.. expenses.Select(e => new PaymentOrderItem(e.Id, []))]);

    private static Task<PaymentOrderDto> StartAsync(TestWorld world, params Application.Entities.Expense[] expenses) =>
        world.PaymentOrderService().StartAsync(Request(expenses), CancellationToken.None);

    private static Task<PaymentOrderDto> CheckAsync(TestWorld world, PaymentOrderDto order) =>
        world.PaymentOrderService().CheckAsync(order.Id, CancellationToken.None);

    // ---- Starting ----

    [Fact]
    public async Task Start_BankGetsEveryExpense_AndNothingIsPaidYet()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;

        var order = await StartAsync(world, first, second);

        Assert.Equal(PaymentOrderStatus.Waiting, order.Status);
        Assert.Equal(62.40m, order.Total);
        Assert.Equal(0m, order.PaidTotal);
        Assert.Equal("https://bank.test/pay/P1", order.ConfirmUrl);
        var sent = Assert.Single(world.Bank.Started);
        Assert.Equal([first.Amount, second.Amount], sent.Lines.Select(l => l.Amount));
        Assert.Equal(WorkerIban, sent.Lines[0].Iban);
        Assert.All(sent.Lines, l => Assert.True(l.EndToEndId.Length <= 35)); // the longest number SEPA allows
        using var fresh = world.FreshDb();
        Assert.All(await fresh.Expenses.ToListAsync(), e => Assert.Equal(ExpenseStatus.Approved, e.Status));
        Assert.Empty(await world.PaymentService().GetApprovedAsync(CancellationToken.None)); // not offered for paying again
    }

    [Fact]
    public async Task Start_OrderIsSavedBeforeTheBankHearsAboutIt()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        BankTransferStatus? seen = null;
        world.Bank.DuringStart = () =>
        {
            using var other = world.FreshDb(); // what another request would see at that moment
            seen = other.BankTransfers.Single(t => t.ExpenseId == first.Id).Status;
        };

        await StartAsync(world, first);

        Assert.Equal(BankTransferStatus.Sent, seen);
    }

    [Fact]
    public async Task Start_BankDoesNotAnswer_NothingChanges()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        world.Bank.IsDown = true;

        await Assert.ThrowsAsync<UnavailableException>(() => StartAsync(world, first));

        using var fresh = world.FreshDb();
        Assert.Equal(PaymentOrderStatus.Cancelled, (await fresh.PaymentOrders.SingleAsync()).Status);
        world.Bank.IsDown = false;
        var second = await StartAsync(world, first); // it can be paid at once, with another number
        Assert.NotEqual(world.Bank.Started[0].Number, second.Number);
    }

    [Fact]
    public async Task Start_OneExpenseCannotBePaid_NothingLeaves()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var own = Approved(world, world.Accountant, receipt: "CK-3");

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => StartAsync(world, first, own));

        Assert.Equal("You cannot pay your own expense.", error.Message);
        Assert.Empty(world.Bank.Started);
        using var fresh = world.FreshDb();
        Assert.Empty(await fresh.PaymentOrders.ToListAsync());
    }

    [Fact]
    public async Task Start_ExpenseIsAlreadyInAnotherOrder_Throws()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;
        await StartAsync(world, first);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => StartAsync(world, first, second));

        Assert.Contains("already sent to the bank", error.Message);
        Assert.Single(world.Bank.Started);
    }

    [Fact]
    public async Task Start_TheSameExpenseTwiceInOneRequest_IsSentOnce()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;

        var order = await StartAsync(world, first, first);

        Assert.Single(order.Lines);
    }

    [Fact]
    public async Task Start_OutdatedVersion_IsAConflict()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var request = new StartPaymentRequest(PaymentChannel.Bank, [new PaymentOrderItem(first.Id, [9, 9])]);

        await Assert.ThrowsAsync<ConflictException>(() => world.PaymentOrderService().StartAsync(request, CancellationToken.None));

        Assert.Empty(world.Bank.Started);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(51)]
    public async Task Start_NoneOrTooMany_Throws(int count)
    {
        var (world, _, _) = TwoToPay();
        using var __ = world;
        var request = new StartPaymentRequest(PaymentChannel.Bank, [.. Enumerable.Range(1, count).Select(i => new PaymentOrderItem(i, []))]);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentOrderService().StartAsync(request, CancellationToken.None));
    }

    [Fact]
    public async Task Start_WithoutTheRightRole_Throws403()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        world.LoginAs(world.Colleague, AppRoles.Employee);
        await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(world, first));
        world.LoginAs(world.Manager, AppRoles.Manager); // an ordinary manager, not the director
        await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(world, first));

        Assert.Empty(world.Bank.Started);
    }

    // ---- How it can end ----

    [Fact]
    public async Task Check_Paid_ExpensesGetTheNumbersOfTheBank()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;
        var order = await StartAsync(world, first, second);
        world.Bank.EverybodyIsPaid();

        var after = await CheckAsync(world, order);

        Assert.Equal(PaymentOrderStatus.Finished, after.Status);
        Assert.Equal(after.Total, after.PaidTotal);
        Assert.Null(after.ConfirmUrl);
        using var fresh = world.FreshDb();
        var saved = await fresh.Expenses.Include(e => e.Transfers).ToListAsync();
        Assert.All(saved, e =>
        {
            Assert.Equal(ExpenseStatus.Paid, e.Status);
            Assert.Equal(e.Transfers.Single().Reference, e.PaymentReference);
            Assert.StartsWith("BANK-", e.PaymentReference);
            Assert.Equal(world.Accountant.Id, e.PaidById);
        });
        Assert.Equal(2, await fresh.AuditLogs.CountAsync(a => a.Action == AuditActions.ExpensePaid));
    }

    [Fact]
    public async Task Check_AskedAgainAfterTheEnd_ChangesNothing()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.Bank.EverybodyIsPaid();
        await CheckAsync(world, order);

        await CheckAsync(world, order);

        using var fresh = world.FreshDb();
        Assert.Equal(1, await fresh.AuditLogs.CountAsync(a => a.Action == AuditActions.ExpensePaid));
    }

    [Fact]
    public async Task Check_OneIsRefused_OnlyThatOneComesBackWithTheReason()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;
        var order = await StartAsync(world, first, second);
        world.Bank.Decide = line => line.Iban == WorkerIban ? TransferAnswerKind.Refused : TransferAnswerKind.Paid;

        var after = await CheckAsync(world, order);

        Assert.Equal(PaymentOrderStatus.Finished, after.Status);
        Assert.Equal(12.40m, after.PaidTotal);
        var item = Assert.Single(await world.PaymentService().GetApprovedAsync(CancellationToken.None));
        Assert.Equal(first.Id, item.Id);
        Assert.Contains("Check the IBAN", item.LastRefusal);

        // The account was fixed: another attempt is another transfer with another number
        world.Bank.EverybodyIsPaid();
        await CheckAsync(world, await StartAsync(world, first));
        using var fresh = world.FreshDb();
        var transfers = await fresh.BankTransfers.Where(t => t.ExpenseId == first.Id).OrderBy(t => t.Id).ToListAsync();
        Assert.Equal([BankTransferStatus.Rejected, BankTransferStatus.Accepted], transfers.Select(t => t.Status));
        Assert.NotEqual(transfers[0].EndToEndId, transfers[1].EndToEndId);
    }

    [Fact]
    public async Task Check_BankIsStillWorking_TheOrderStaysOpen()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.Bank.Decide = _ => TransferAnswerKind.Processing;

        Assert.Equal(PaymentOrderStatus.Processing, (await CheckAsync(world, order)).Status);
        world.Bank.EverybodyIsPaid();
        Assert.Equal(PaymentOrderStatus.Finished, (await CheckAsync(world, order)).Status);
    }

    [Fact]
    public async Task Check_CancelledInTheBank_ExpensesCanBePaidAgain()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;
        var order = await StartAsync(world, first, second);
        world.Bank.Decide = _ => TransferAnswerKind.Cancelled;

        Assert.Equal(PaymentOrderStatus.Cancelled, (await CheckAsync(world, order)).Status);

        var queue = await world.PaymentService().GetApprovedAsync(CancellationToken.None);
        Assert.Equal(2, queue.Count);
        Assert.All(queue, i => Assert.Null(i.LastRefusal));
    }

    [Fact]
    public async Task Check_BankIsSilent_NothingIsLost()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.Bank.IsDown = true;

        var after = await CheckAsync(world, order);

        Assert.Equal(BankContact.Silent, after.Contact);
        Assert.Equal(PaymentOrderStatus.Waiting, after.Status);
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => // nobody may pay it a second time by hand meanwhile
            world.PaymentService().MarkPaidAsync(first.Id, new PaymentRequest("PAV-1", []), CancellationToken.None));
        Assert.Contains("already sent to the bank", error.Message);
    }

    [Fact]
    public async Task Check_BankDoesNotKnowTheOrder_APersonDecides()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.Bank.HasForgotten = true;

        Assert.Equal(BankContact.Unknown, (await CheckAsync(world, order)).Contact);
        var after = await world.PaymentOrderService().MarkPaidAsync(order.Id, CancellationToken.None);

        Assert.Equal(PaymentOrderStatus.Finished, after.Status);
        Assert.Equal(world.Bank.Started[0].Lines[0].EndToEndId, Assert.Single(after.Lines).Reference); // our number, printed on the statement
    }

    [Fact]
    public async Task MarkPaid_WhileTheBankCanAnswer_IsNotAllowed()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentOrderService().MarkPaidAsync(order.Id, CancellationToken.None));

        world.Bank.IsDown = true; // silence is not a reason either: the bank may answer later
        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentOrderService().MarkPaidAsync(order.Id, CancellationToken.None));
    }

    // ---- Cancelling ----

    [Fact]
    public async Task Cancel_NotConfirmedYet_IsStoppedInTheBankToo()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);

        var after = await world.PaymentOrderService().CancelAsync(order.Id, CancellationToken.None);

        Assert.Equal(PaymentOrderStatus.Cancelled, after.Status);
        Assert.Equal(TransferAnswerKind.Cancelled, world.Bank.Decide(world.Bank.Started[0].Lines[0]));
    }

    [Fact]
    public async Task Cancel_ConfirmedAMomentAgo_ShowsThatItIsPaid()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.Bank.EverybodyIsPaid();

        var after = await world.PaymentOrderService().CancelAsync(order.Id, CancellationToken.None);

        Assert.Equal(PaymentOrderStatus.Finished, after.Status);
        Assert.Equal(after.Total, after.PaidTotal);
    }

    [Fact]
    public async Task Cancel_BankDoesNotAnswer_TheOrderStaysOpen()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.Bank.IsDown = true;

        await Assert.ThrowsAsync<UnavailableException>(() => world.PaymentOrderService().CancelAsync(order.Id, CancellationToken.None));

        using var fresh = world.FreshDb();
        Assert.Equal(PaymentOrderStatus.Waiting, (await fresh.PaymentOrders.SingleAsync()).Status);
    }

    // ---- Who sees and decides ----

    [Fact]
    public async Task AnotherAccountant_SeesTheOrderButNotTheLink_AndTheFirstOneStaysThePayer()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, first);
        world.LoginAs(world.OtherManager, AppRoles.Accountant);

        var seen = Assert.Single((await world.PaymentOrderService().GetDeskAsync(CancellationToken.None)).OpenOrders);
        Assert.Null(seen.ConfirmUrl); // whoever confirms in the bank pays, and it could be their own expense
        Assert.True(seen.CanDecide);
        world.Bank.EverybodyIsPaid();
        await CheckAsync(world, order);

        using var fresh = world.FreshDb();
        Assert.Equal(world.Accountant.Id, (await fresh.Expenses.SingleAsync(e => e.Id == first.Id)).PaidById);
    }

    [Fact]
    public async Task SomebodyWhoseExpenseIsInTheOrder_CannotDecideAboutIt()
    {
        var (world, _, second) = TwoToPay();
        using var __ = world;
        var order = await StartAsync(world, second);
        world.LoginAs(world.Colleague, AppRoles.Accountant);
        world.Bank.HasForgotten = true;

        Assert.False((await CheckAsync(world, order)).CanDecide);
        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentOrderService().MarkPaidAsync(order.Id, CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentOrderService().CancelAsync(order.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Director_PaysAnAccountant_AndSeesOnlyOwnOrders()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        world.Accountant.Iban = WorkerIban;
        var accountants = Approved(world, world.Accountant, receipt: "CK-9");
        world.GiveRole(world.Accountant, AppRoles.Accountant);
        var others = await StartAsync(world, first);

        world.LoginAs(world.Director, AppRoles.Manager);
        var own = await StartAsync(world, accountants);

        Assert.DoesNotContain(WorkerIban, Assert.Single(own.Lines).Iban); // the director does not see full accounts
        Assert.Equal(own.Id, Assert.Single((await world.PaymentOrderService().GetDeskAsync(CancellationToken.None)).OpenOrders).Id);
        await Assert.ThrowsAsync<NotFoundException>(() => world.PaymentOrderService().GetAsync(others.Id, CancellationToken.None));
    }

    // ---- The file for the bank the company already has ----

    [Fact]
    public async Task File_IsPaidWhenAPersonSaysSo_AndTheBankIsNotAsked()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;
        var orders = world.PaymentOrderService();
        var order = await orders.StartAsync(Request(PaymentChannel.File, first, second), CancellationToken.None);
        Assert.Null(order.ConfirmUrl);

        var file = await orders.GetFileAsync(order.Id, CancellationToken.None);
        Assert.Equal(order.Number + ".xml", file.FileName);
        var after = await orders.MarkPaidAsync(order.Id, CancellationToken.None);

        Assert.Equal(PaymentOrderStatus.Finished, after.Status);
        Assert.Empty(world.Bank.Started);
        // The file of a finished order could be paid for the second time
        await Assert.ThrowsAsync<BusinessRuleException>(() => orders.GetFileAsync(order.Id, CancellationToken.None));
    }

    [Fact]
    public async Task File_Cancelled_ExpensesCanBePaidAgain()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        var orders = world.PaymentOrderService();
        var order = await orders.StartAsync(Request(PaymentChannel.File, first), CancellationToken.None);

        await orders.CancelAsync(order.Id, CancellationToken.None);

        Assert.Equal(2, (await world.PaymentService().GetApprovedAsync(CancellationToken.None)).Count);
    }

    [Fact]
    public async Task File_IsNotForTheDirector() // it has the full accounts of the employees
    {
        var (world, _, _) = TwoToPay();
        using var __ = world;
        var accountants = Approved(world, world.Accountant, receipt: "CK-9");
        world.GiveRole(world.Accountant, AppRoles.Accountant);
        world.LoginAs(world.Director, AppRoles.Manager);

        Assert.False((await world.PaymentOrderService().GetDeskAsync(CancellationToken.None)).CanPayWithFile);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentOrderService().StartAsync(Request(PaymentChannel.File, accountants), CancellationToken.None));
    }

    [Fact]
    public async Task CompanyWithoutAnAccount_CanOnlyMarkByHand()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        world.Company.Iban = "";

        var desk = await world.PaymentOrderService().GetDeskAsync(CancellationToken.None);

        Assert.False(desk.CanPayThroughBank);
        Assert.False(desk.CanPayWithFile);
        await Assert.ThrowsAsync<BusinessRuleException>(() => StartAsync(world, first));
    }

    // ---- In the background ----

    [Fact]
    public async Task Background_FinishesOrdersNobodyIsLookingAt()
    {
        var (world, first, second) = TwoToPay();
        using var _ = world;
        await StartAsync(world, first);
        await StartAsync(world, second);
        world.Bank.EverybodyIsPaid();

        await world.PaymentOrderUpdater().AskAboutAllAsync(CancellationToken.None);

        using var fresh = world.FreshDb();
        Assert.All(await fresh.Expenses.ToListAsync(), e => Assert.Equal(ExpenseStatus.Paid, e.Status));
    }

    [Fact]
    public async Task Background_ServerStoppedBeforeTheBankHeard_TheOrderIsCancelled()
    {
        var (world, first, _) = TwoToPay();
        using var __ = world;
        world.Bank.DuringStart = () => throw new InvalidOperationException("The server was switched off.");
        await Assert.ThrowsAsync<InvalidOperationException>(() => StartAsync(world, first));

        await world.PaymentOrderUpdater().AskAboutAllAsync(CancellationToken.None); // too early: it may still be on its way
        using (var fresh = world.FreshDb())
        {
            Assert.Equal(PaymentOrderStatus.Waiting, (await fresh.PaymentOrders.SingleAsync()).Status);
        }

        world.Time.Advance(TimeSpan.FromMinutes(3));
        await world.PaymentOrderUpdater().AskAboutAllAsync(CancellationToken.None);
        Assert.Equal(2, (await world.PaymentService().GetApprovedAsync(CancellationToken.None)).Count);
    }
}
