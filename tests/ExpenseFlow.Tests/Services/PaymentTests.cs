using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Payment by the accountant: only approved expenses, four eyes.
public class PaymentTests
{
    private static readonly PaymentRequest Ref = new("PAV-2026-1", []);

    private static Application.Entities.Expense Approved(TestWorld world, Application.Entities.Employee? author = null)
    {
        var expense = world.AddExpense(author ?? world.Worker);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        return expense;
    }

    // ---- The queue ----

    [Fact]
    public async Task Queue_ShowsOnlyApprovedExpenses_WithApproverAndIban()
    {
        using var world = new TestWorld();
        world.Worker.Iban = "LT121000011101001000";
        world.Db.SaveChanges();
        var approved = Approved(world);
        world.AddExpense(world.Colleague, world.Details(receipt: "CK-2")); // only Submitted so far
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var queue = await world.PaymentService().GetApprovedAsync(CancellationToken.None);

        var item = Assert.Single(queue);
        Assert.Equal(approved.Id, item.Id);
        Assert.Equal("Eglė Petrauskienė", item.ApproverName);
        Assert.Equal("LT121000011101001000", item.Iban); // the accountant needs it for the transfer
        Assert.True(item.CanPay);
    }

    [Fact]
    public async Task Queue_OwnExpense_CannotBePaidByAuthor()
    {
        using var world = new TestWorld();
        var own = Approved(world, world.Accountant); // the accountant submitted it herself, a manager approved it
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var item = (await world.PaymentService().GetApprovedAsync(CancellationToken.None)).Single(q => q.Id == own.Id);

        Assert.False(item.CanPay); // does not pay her own expense
    }

    [Fact]
    public async Task Queue_WithoutAccountantRole_Throws403()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Manager, AppRoles.Manager);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().GetApprovedAsync(CancellationToken.None));
    }

    // ---- Payment ----

    [Fact]
    public async Task MarkPaid_WithStaleRowVersion_IsConflict() // another user has just changed the expense
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<ConflictException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, new PaymentRequest("PAV-2026-1", [9, 9]), CancellationToken.None));

        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Approved, (await fresh.Expenses.SingleAsync()).Status);
    }


    [Fact]
    public async Task MarkPaid_Valid_SetsPaidDataAndWritesAudit()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None);

        var saved = await world.Db.Expenses.SingleAsync();
        Assert.Equal(ExpenseStatus.Paid, saved.Status);
        Assert.Equal(world.Accountant.Id, saved.PaidById);
        Assert.Equal("PAV-2026-1", saved.PaymentReference);
        Assert.Equal(AuditActions.ExpensePaid, (await world.Db.AuditLogs.SingleAsync()).Action);
    }

    [Fact]
    public async Task MarkPaid_NotApproved_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // only Submitted
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_OwnExpense_Throws()
    {
        using var world = new TestWorld();
        var own = Approved(world, world.Accountant);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(own.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_ByTheApprover_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world); // approved by Eglė
        // Eglė also has the accountant role (e.g. by mistake): the manager who approved still does not pay
        world.LoginAs(world.Manager, AppRoles.Accountant);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_BadReference_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, new PaymentRequest("pav 1", []), CancellationToken.None));

        Assert.Equal("paymentReference", ex.Field);
        Assert.Equal(ExpenseStatus.Approved, (await world.Db.Expenses.SingleAsync()).Status); // nothing was saved
    }

    // ---- The director pays the accountant's expense ----

    /// <summary>The accountant's expense, approved by the given manager.</summary>
    private static Application.Entities.Expense AccountantsExpenseApprovedBy(TestWorld world, Application.Entities.Employee approver)
    {
        var expense = world.AddExpense(world.Accountant);
        expense.Approve(approver.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        return expense;
    }

    [Fact]
    public async Task MarkPaid_DirectorPaysAccountantsExpense_Succeeds()
    {
        using var world = new TestWorld();
        var expense = AccountantsExpenseApprovedBy(world, world.Manager);
        world.LoginAs(world.Director, AppRoles.Manager);

        await world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None);

        var saved = await world.Db.Expenses.SingleAsync();
        Assert.Equal(ExpenseStatus.Paid, saved.Status);
        Assert.Equal(world.Director.Id, saved.PaidById);
    }

    [Fact]
    public async Task MarkPaid_DirectorCannotPayOrdinaryEmployeesExpense()
    {
        using var world = new TestWorld();
        var expense = Approved(world); // Paulius is not an accountant: this one is the accountant's job
        world.LoginAs(world.Director, AppRoles.Manager);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
        Assert.Equal(ExpenseStatus.Approved, (await world.Db.Expenses.SingleAsync()).Status);
    }

    [Fact]
    public async Task MarkPaid_DirectorWhoApprovedAccountantsExpense_CanPayIt()
    {
        using var world = new TestWorld();
        // The accountant's manager is the director, who both approves and pays, otherwise the expense would stay unpaid
        var expense = AccountantsExpenseApprovedBy(world, world.Director);
        world.LoginAs(world.Director, AppRoles.Manager);

        var item = Assert.Single(await world.PaymentService().GetApprovedAsync(CancellationToken.None));
        Assert.True(item.CanPay);
        await world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None);

        var saved = await world.Db.Expenses.SingleAsync();
        Assert.Equal(ExpenseStatus.Paid, saved.Status);
        Assert.Equal(world.Director.Id, saved.PaidById);
    }

    [Fact]
    public async Task MarkPaid_AccountantCannotPayOwnExpense_EvenWhenDirectorApproved()
    {
        using var world = new TestWorld();
        var expense = AccountantsExpenseApprovedBy(world, world.Director);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        // The exception is only for the director: the accountant still does not touch her own money
        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_OrdinaryManagerCannotPayAccountantsExpense()
    {
        using var world = new TestWorld();
        var expense = AccountantsExpenseApprovedBy(world, world.OtherManager);
        world.LoginAs(world.Manager, AppRoles.Manager); // a manager but not the director (has a manager of her own)

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task Queue_ForDirector_ShowsOnlyAccountantsExpenses()
    {
        using var world = new TestWorld();
        Approved(world); // Paulius: not shown to the director
        var accountants = AccountantsExpenseApprovedBy(world, world.Manager);
        world.LoginAs(world.Director, AppRoles.Manager);

        var queue = await world.PaymentService().GetApprovedAsync(CancellationToken.None);

        var item = Assert.Single(queue);
        Assert.Equal(accountants.Id, item.Id);
        Assert.True(item.CanPay);
    }

    [Fact]
    public async Task MarkPaid_WithoutAccountantRole_Throws403()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    // ---- Paying through the bank (several at once, the bank gives the number) ----

    private static BatchPaymentRequest Batch(params Application.Entities.Expense[] expenses) =>
        new([.. expenses.Select(e => new BatchPaymentItem(e.Id, []))]);

    [Fact]
    public async Task PayBatch_BankGivesReference_ExpensesBecomePaid()
    {
        using var world = new TestWorld();
        world.Worker.Iban = "LT121000011101001000";
        world.Db.SaveChanges();
        var first = Approved(world);
        var second = world.AddExpense(world.Worker, world.Details(receipt: "CK-2"));
        second.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var result = await world.PaymentService().PayBatchAsync(Batch(first, second), CancellationToken.None);

        Assert.Equal(2, result.PaidCount);
        Assert.Equal(0, result.FailedCount);
        Assert.Equal(first.Amount + second.Amount, result.PaidAmount);
        // The transfer went to the employee's IBAN, and the system wrote in the number: the accountant copied nothing
        Assert.All(world.Bank.Sent, t => Assert.Equal("LT121000011101001000", t.BeneficiaryIban));
        using var fresh = world.FreshDb();
        var saved = await fresh.Expenses.OrderBy(e => e.Id).ToListAsync();
        Assert.All(saved, e => Assert.Equal(ExpenseStatus.Paid, e.Status));
        Assert.Equal(["TEST-1", "TEST-2"], saved.Select(e => e.PaymentReference));
        Assert.Equal(2, await fresh.AuditLogs.CountAsync(a => a.Action == AuditActions.ExpensePaid));
    }

    [Fact]
    public async Task PayBatch_BankRejects_OnlyThatExpenseStaysApproved()
    {
        using var world = new TestWorld();
        world.Colleague.Iban = "LT000000000000000000";
        world.Db.SaveChanges();
        var ok = Approved(world);
        var badIban = Approved(world, world.Colleague);
        world.Bank.RejectIbans.Add("LT000000000000000000");
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var result = await world.PaymentService().PayBatchAsync(Batch(ok, badIban), CancellationToken.None);

        Assert.Equal(1, result.PaidCount);
        var failed = Assert.Single(result.Lines, l => !l.Paid);
        Assert.Equal(badIban.Id, failed.ExpenseId);
        Assert.Contains("The bank refused the payment", failed.Error);
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Approved, (await fresh.Expenses.SingleAsync(e => e.Id == badIban.Id)).Status);
        Assert.Equal(ExpenseStatus.Paid, (await fresh.Expenses.SingleAsync(e => e.Id == ok.Id)).Status);
    }

    [Fact]
    public async Task PayBatch_OwnExpense_NoMoneySentToBank() // the four eyes rule is checked before the transfer
    {
        using var world = new TestWorld();
        var own = Approved(world, world.Accountant);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var result = await world.PaymentService().PayBatchAsync(Batch(own), CancellationToken.None);

        var line = Assert.Single(result.Lines);
        Assert.False(line.Paid);
        Assert.Equal("You cannot pay your own expense.", line.Error);
        Assert.Empty(world.Bank.Sent); // the money did not leave
    }

    [Fact]
    public async Task PayBatch_StaleRowVersion_IsReportedAsConflict() // R17
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var result = await world.PaymentService().PayBatchAsync(new BatchPaymentRequest([new BatchPaymentItem(expense.Id, [9, 9])]), CancellationToken.None);

        var line = Assert.Single(result.Lines);
        Assert.False(line.Paid);
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Approved, (await fresh.Expenses.SingleAsync()).Status);
    }

    [Fact]
    public async Task PayBatch_SameExpenseTwice_PaidOnce()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var result = await world.PaymentService().PayBatchAsync(Batch(expense, expense), CancellationToken.None);

        Assert.Equal(1, result.PaidCount);
        Assert.Single(world.Bank.Sent); // the bank did not get two transfers for the same expense
    }

    // ---- Money must never move twice ----

    [Fact]
    public async Task PayBatch_TransferIsSavedBeforeTheOrderLeaves()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        BankTransferStatus? seenDuringSend = null;
        world.Bank.DuringSend = () =>
        {
            using var other = world.FreshDb(); // what another request would see at that moment
            seenDuringSend = other.BankTransfers.Single(t => t.ExpenseId == expense.Id).Status;
        };

        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        Assert.Equal(BankTransferStatus.Sent, seenDuringSend);
    }

    [Fact]
    public async Task PayBatch_AnswerLost_RetryRepeatsTheSameTransfer()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        world.Bank.LoseAnswer = true;

        var first = await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        Assert.Contains("The bank did not answer", Assert.Single(first.Lines).Error);
        using (var fresh = world.FreshDb())
        {
            var waiting = await fresh.Expenses.SingleAsync();
            Assert.Equal(ExpenseStatus.Approved, waiting.Status);
            Assert.NotNull(waiting.TransferSentAt);
        }

        world.Bank.LoseAnswer = false;
        var second = await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        Assert.Equal("TEST-1", Assert.Single(second.Lines).PaymentReference);
        Assert.Single(world.Bank.Sent); // two attempts, one payment
        using var after = world.FreshDb();
        Assert.Equal(ExpenseStatus.Paid, (await after.Expenses.SingleAsync()).Status);
        Assert.Null((await after.Expenses.SingleAsync()).TransferSentAt);
        Assert.Equal(BankTransferStatus.Accepted, (await after.BankTransfers.SingleAsync()).Status);
    }

    [Fact]
    public async Task MarkPaid_ByHand_WhileTheBankHasNotAnswered_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        world.Bank.LoseAnswer = true;
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));

        Assert.Contains("already sent to the bank", error.Message);
    }

    [Fact]
    public async Task PayBatch_AfterRejection_NewAttemptGetsNewNumber()
    {
        using var world = new TestWorld();
        world.Worker.Iban = "LT000000000000000000";
        world.Db.SaveChanges();
        var expense = Approved(world);
        world.Bank.RejectIbans.Add("LT000000000000000000");
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        world.Bank.RejectIbans.Clear(); // the account was fixed
        var result = await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        Assert.Equal(1, result.PaidCount);
        using var fresh = world.FreshDb();
        var transfers = await fresh.BankTransfers.OrderBy(t => t.Id).ToListAsync();
        Assert.Equal([BankTransferStatus.Rejected, BankTransferStatus.Accepted], transfers.Select(t => t.Status));
        Assert.NotEqual(transfers[0].EndToEndId, transfers[1].EndToEndId);
    }

    [Fact]
    public async Task PayBatch_AnotherAccountantFinishes_FirstOneStaysThePayer()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        world.Bank.LoseAnswer = true;
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        world.Bank.LoseAnswer = false;
        world.LoginAs(world.Colleague, AppRoles.Accountant);
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        using var fresh = world.FreshDb();
        Assert.Equal(world.Accountant.Id, (await fresh.Expenses.SingleAsync()).PaidById);
    }

    [Fact]
    public async Task PayBatch_Empty_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().PayBatchAsync(new BatchPaymentRequest([]), CancellationToken.None));
    }

    [Fact]
    public async Task PayBatch_WithoutAccountantRole_Throws403()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None));
        Assert.Empty(world.Bank.Sent);
    }
}
