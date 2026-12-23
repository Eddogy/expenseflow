using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Buhalterio apmokėjimas: tik patvirtintos išlaidos, keturių akių principas.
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

    // ---- Eilė ----

    [Fact]
    public async Task Queue_ShowsOnlyApprovedExpenses_WithApproverAndIban()
    {
        using var world = new TestWorld();
        world.Worker.Iban = "LT121000011101001000";
        world.Db.SaveChanges();
        var approved = Approved(world);
        world.AddExpense(world.Colleague, world.Details(receipt: "CK-2")); // dar tik Pateikta
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var queue = await world.PaymentService().GetApprovedAsync(CancellationToken.None);

        var item = Assert.Single(queue);
        Assert.Equal(approved.Id, item.Id);
        Assert.Equal("Eglė Petrauskienė", item.ApproverName);
        Assert.Equal("LT121000011101001000", item.Iban); // buhalteriui reikia pavedimui
        Assert.True(item.CanPay);
    }

    [Fact]
    public async Task Queue_OwnExpense_CannotBePaidByAuthor()
    {
        using var world = new TestWorld();
        var own = Approved(world, world.Accountant); // pati buhalterė pateikė, vadovė patvirtino
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var item = (await world.PaymentService().GetApprovedAsync(CancellationToken.None)).Single(q => q.Id == own.Id);

        Assert.False(item.CanPay); // savo išlaidos neapmoka
    }

    [Fact]
    public async Task Queue_WithoutAccountantRole_Throws403()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().GetApprovedAsync(CancellationToken.None));
    }

    // ---- Apmokėjimas ----

    [Fact]
    public async Task MarkPaid_WithStaleRowVersion_IsConflict() // R17: išlaidą ką tik pakeitė kitas naudotojas
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<ConflictException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, new PaymentRequest("PAV-2026-1", [9, 9]), CancellationToken.None));

        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Patvirtinta, (await fresh.Expenses.SingleAsync()).Status);
    }


    [Fact]
    public async Task MarkPaid_Valid_SetsPaidDataAndWritesAudit()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None);

        var saved = await world.Db.Expenses.SingleAsync();
        Assert.Equal(ExpenseStatus.Apmoketa, saved.Status);
        Assert.Equal(world.Accountant.Id, saved.PaidById);
        Assert.Equal("PAV-2026-1", saved.PaymentReference);
        Assert.Equal(AuditActions.ExpensePaid, (await world.Db.AuditLogs.SingleAsync()).Action);
    }

    [Fact]
    public async Task MarkPaid_NotApproved_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // tik Pateikta
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_OwnExpense_Throws()
    {
        using var world = new TestWorld();
        var own = Approved(world, world.Accountant);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(own.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_ByTheApprover_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world); // tvirtino Eglė
        // Eglė turi ir buhalterio vaidmenį (pvz., per klaidą): tvirtinęs vadovas vis tiek neapmoka
        world.LoginAs(world.Manager, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_BadReference_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, new PaymentRequest("pav 1", []), CancellationToken.None));

        Assert.Equal("paymentReference", ex.Field);
        Assert.Equal(ExpenseStatus.Patvirtinta, (await world.Db.Expenses.SingleAsync()).Status); // nieko neįrašyta
    }

    // ---- Buhalterio išlaidą apmoka direktorius (R11) ----

    /// <summary>Buhalterės išlaida, patvirtinta nurodyto vadovo.</summary>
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
        world.LoginAs(world.Director, AppRoles.Vadovas);

        await world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None);

        var saved = await world.Db.Expenses.SingleAsync();
        Assert.Equal(ExpenseStatus.Apmoketa, saved.Status);
        Assert.Equal(world.Director.Id, saved.PaidById);
    }

    [Fact]
    public async Task MarkPaid_DirectorCannotPayOrdinaryEmployeesExpense()
    {
        using var world = new TestWorld();
        var expense = Approved(world); // Paulius, ne buhalteris – tai buhalterės darbas
        world.LoginAs(world.Director, AppRoles.Vadovas);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
        Assert.Equal(ExpenseStatus.Patvirtinta, (await world.Db.Expenses.SingleAsync()).Status);
    }

    [Fact]
    public async Task MarkPaid_DirectorWhoApprovedAccountantsExpense_CanPayIt()
    {
        using var world = new TestWorld();
        // Buhalterės vadovas – direktorius: jis ir tvirtina, ir apmoka, kitaip išlaida liktų neapmokėta
        var expense = AccountantsExpenseApprovedBy(world, world.Director);
        world.LoginAs(world.Director, AppRoles.Vadovas);

        var item = Assert.Single(await world.PaymentService().GetApprovedAsync(CancellationToken.None));
        Assert.True(item.CanPay);
        await world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None);

        var saved = await world.Db.Expenses.SingleAsync();
        Assert.Equal(ExpenseStatus.Apmoketa, saved.Status);
        Assert.Equal(world.Director.Id, saved.PaidById);
    }

    [Fact]
    public async Task MarkPaid_AccountantCannotPayOwnExpense_EvenWhenDirectorApproved()
    {
        using var world = new TestWorld();
        var expense = AccountantsExpenseApprovedBy(world, world.Director);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        // Išimtis tik direktoriui: savo pinigų buhalterė vis tiek neliečia
        await Assert.ThrowsAsync<BusinessRuleException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task MarkPaid_OrdinaryManagerCannotPayAccountantsExpense()
    {
        using var world = new TestWorld();
        var expense = AccountantsExpenseApprovedBy(world, world.OtherManager);
        world.LoginAs(world.Manager, AppRoles.Vadovas); // vadovė, bet ne direktorė (turi savo vadovą)

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    [Fact]
    public async Task Queue_ForDirector_ShowsOnlyAccountantsExpenses()
    {
        using var world = new TestWorld();
        Approved(world); // Paulius – direktoriui nerodoma
        var accountants = AccountantsExpenseApprovedBy(world, world.Manager);
        world.LoginAs(world.Director, AppRoles.Vadovas);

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
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));
    }

    // ---- Apmokėjimas per banką (keli iš karto, numerį suteikia bankas) ----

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
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var result = await world.PaymentService().PayBatchAsync(Batch(first, second), CancellationToken.None);

        Assert.Equal(2, result.PaidCount);
        Assert.Equal(0, result.FailedCount);
        Assert.Equal(first.Amount + second.Amount, result.PaidAmount);
        // Pavedimas nuėjo darbuotojui į jo IBAN, o numerį įrašė sistema – buhalteris nieko neperrašė
        Assert.All(world.Bank.Sent, t => Assert.Equal("LT121000011101001000", t.BeneficiaryIban));
        using var fresh = world.FreshDb();
        var saved = await fresh.Expenses.OrderBy(e => e.Id).ToListAsync();
        Assert.All(saved, e => Assert.Equal(ExpenseStatus.Apmoketa, e.Status));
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
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var result = await world.PaymentService().PayBatchAsync(Batch(ok, badIban), CancellationToken.None);

        Assert.Equal(1, result.PaidCount);
        var failed = Assert.Single(result.Lines, l => !l.Paid);
        Assert.Equal(badIban.Id, failed.ExpenseId);
        Assert.Contains("Bankas atmetė", failed.Error);
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Patvirtinta, (await fresh.Expenses.SingleAsync(e => e.Id == badIban.Id)).Status);
        Assert.Equal(ExpenseStatus.Apmoketa, (await fresh.Expenses.SingleAsync(e => e.Id == ok.Id)).Status);
    }

    [Fact]
    public async Task PayBatch_OwnExpense_NoMoneySentToBank() // R11 tikrinama prieš pavedimą
    {
        using var world = new TestWorld();
        var own = Approved(world, world.Accountant);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var result = await world.PaymentService().PayBatchAsync(Batch(own), CancellationToken.None);

        var line = Assert.Single(result.Lines);
        Assert.False(line.Paid);
        Assert.Equal("Savo išlaidos apmokėti negalima.", line.Error);
        Assert.Empty(world.Bank.Sent); // pinigai neišėjo
    }

    [Fact]
    public async Task PayBatch_StaleRowVersion_IsReportedAsConflict() // R17
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var result = await world.PaymentService().PayBatchAsync(new BatchPaymentRequest([new BatchPaymentItem(expense.Id, [9, 9])]), CancellationToken.None);

        var line = Assert.Single(result.Lines);
        Assert.False(line.Paid);
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Patvirtinta, (await fresh.Expenses.SingleAsync()).Status);
    }

    [Fact]
    public async Task PayBatch_SameExpenseTwice_PaidOnce()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var result = await world.PaymentService().PayBatchAsync(Batch(expense, expense), CancellationToken.None);

        Assert.Equal(1, result.PaidCount);
        Assert.Single(world.Bank.Sent); // bankas negavo dviejų pavedimų už tą pačią išlaidą
    }

    // ---- Money must never move twice ----

    [Fact]
    public async Task PayBatch_TransferIsSavedBeforeTheOrderLeaves()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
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
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        world.Bank.LoseAnswer = true;

        var first = await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        Assert.Contains("Bankas neatsakė", Assert.Single(first.Lines).Error);
        using (var fresh = world.FreshDb())
        {
            var waiting = await fresh.Expenses.SingleAsync();
            Assert.Equal(ExpenseStatus.Patvirtinta, waiting.Status);
            Assert.NotNull(waiting.TransferSentAt);
        }

        world.Bank.LoseAnswer = false;
        var second = await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        Assert.Equal("TEST-1", Assert.Single(second.Lines).PaymentReference);
        Assert.Single(world.Bank.Sent); // two attempts, one payment
        using var after = world.FreshDb();
        Assert.Equal(ExpenseStatus.Apmoketa, (await after.Expenses.SingleAsync()).Status);
        Assert.Null((await after.Expenses.SingleAsync()).TransferSentAt);
        Assert.Equal(BankTransferStatus.Accepted, (await after.BankTransfers.SingleAsync()).Status);
    }

    [Fact]
    public async Task MarkPaid_ByHand_WhileTheBankHasNotAnswered_Throws()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        world.Bank.LoseAnswer = true;
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().MarkPaidAsync(expense.Id, Ref, CancellationToken.None));

        Assert.Contains("jau išsiųstas į banką", error.Message);
    }

    [Fact]
    public async Task PayBatch_AfterRejection_NewAttemptGetsNewNumber()
    {
        using var world = new TestWorld();
        world.Worker.Iban = "LT000000000000000000";
        world.Db.SaveChanges();
        var expense = Approved(world);
        world.Bank.RejectIbans.Add("LT000000000000000000");
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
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
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        world.Bank.LoseAnswer = true;
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        world.Bank.LoseAnswer = false;
        world.LoginAs(world.Colleague, AppRoles.Buhalteris);
        await world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None);

        using var fresh = world.FreshDb();
        Assert.Equal(world.Accountant.Id, (await fresh.Expenses.SingleAsync()).PaidById);
    }

    [Fact]
    public async Task PayBatch_Empty_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.PaymentService().PayBatchAsync(new BatchPaymentRequest([]), CancellationToken.None));
    }

    [Fact]
    public async Task PayBatch_WithoutAccountantRole_Throws403()
    {
        using var world = new TestWorld();
        var expense = Approved(world);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.PaymentService().PayBatchAsync(Batch(expense), CancellationToken.None));
        Assert.Empty(world.Bank.Sent);
    }
}
