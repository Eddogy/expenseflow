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
}
