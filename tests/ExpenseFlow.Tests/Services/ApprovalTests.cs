using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Approval by a manager: what gets into the queue, what is not allowed and what only brings a warning.
public class ApprovalTests
{
    private static readonly ApproveRequest NoComment = new((string?)null, []);

    // ---- The queue: whose expenses a manager sees ----

    [Fact]
    public async Task Queue_ShowsSubordinatesSubmittedExpenses_OldestFirst()
    {
        using var world = new TestWorld();
        var newer = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-1), receipt: "CK-1"));
        var older = world.AddExpense(world.Colleague, world.Details(date: TestWorld.Today.AddDays(-5), receipt: "CK-2"));
        world.LoginAs(world.Manager, AppRoles.Manager);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        Assert.Equal([older.Id, newer.Id], queue.Select(q => q.Id)); // the oldest first
    }

    [Fact]
    public async Task Queue_DoesNotShowOwnOtherDepartmentOrAlreadyDecided()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Manager);                // never their own (four eyes)
        world.AddExpense(world.OtherManager);           // another manager's, not from the team
        var decided = world.AddExpense(world.Worker);
        decided.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime); // already approved
        world.Db.SaveChanges();
        world.LoginAs(world.Manager, AppRoles.Manager);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        // Another manager's expense is not in the queue, because their manager (the director) is active: only the director approves it
        Assert.DoesNotContain(queue, q => q.EmployeeId == world.Manager.Id);
        Assert.DoesNotContain(queue, q => q.Id == decided.Id);
        Assert.DoesNotContain(queue, q => q.EmployeeId == world.OtherManager.Id);
    }

    [Fact]
    public async Task Queue_IncludesDirectorsExpense_ForEveryManager()
    {
        using var world = new TestWorld();
        var directors = world.AddExpense(world.Director); // the director has no manager
        world.LoginAs(world.Manager, AppRoles.Manager);
        var queueOfManager = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        world.LoginAs(world.OtherManager, AppRoles.Manager);
        var queueOfOther = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        // Otherwise nobody could approve the director's expenses: they get into the queue of every manager
        Assert.Contains(queueOfManager, q => q.Id == directors.Id);
        Assert.Contains(queueOfOther, q => q.Id == directors.Id);
    }

    [Fact]
    public async Task Queue_IncludesExpensesOfEmployeeWhoseManagerIsInactive()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.Manager.IsActive = false; // Paulius works for Eglė, but Eglė is no longer active
        world.Db.SaveChanges();
        world.LoginAs(world.OtherManager, AppRoles.Manager);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        Assert.Contains(queue, q => q.Id == expense.Id); // an expense must not be left without an approver
    }

    [Fact]
    public async Task Queue_WithoutManagerRole_Throws403()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.ApprovalService().GetQueueAsync(CancellationToken.None));
    }

    // ---- Approving ----

    [Fact]
    public async Task Approve_Valid_ChangesStatusAndWritesAudit()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await world.ApprovalService().ApproveAsync(expense.Id, new ApproveRequest("Tinka", []), CancellationToken.None);

        var saved = await world.Db.Expenses.Include(e => e.Approvals).SingleAsync();
        Assert.Equal(ExpenseStatus.Approved, saved.Status);
        Assert.Equal("Tinka", saved.Approvals.Single().Comment);
        Assert.Equal(AuditActions.ExpenseApproved, (await world.Db.AuditLogs.SingleAsync()).Action);
    }

    [Fact]
    public async Task Approve_WithoutReceipt_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker, withReceipt: false);
        world.LoginAs(world.Manager, AppRoles.Manager);

        // This is an error and not a warning
        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None));
    }

    [Fact]
    public async Task Approve_OtherManagersEmployee_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // from Eglė's team
        world.LoginAs(world.OtherManager, AppRoles.Manager);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None));
    }

    [Fact]
    public async Task Approve_OwnExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Manager);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None));
    }

    [Fact]
    public async Task Approve_DirectorsExpense_ByAnotherManager_Works()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Director);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None);

        Assert.Equal(ExpenseStatus.Approved, (await world.Db.Expenses.SingleAsync()).Status);
    }

    // ---- Rejecting ----

    [Fact]
    public async Task Reject_Valid_SavesCommentAndStatus()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await world.ApprovalService().RejectAsync(expense.Id, new RejectRequest("The receipt is missing", []), CancellationToken.None);

        var saved = await world.Db.Expenses.Include(e => e.Approvals).SingleAsync();
        Assert.Equal(ExpenseStatus.Rejected, saved.Status);
        Assert.Equal("The receipt is missing", saved.Approvals.Single().Comment);
    }

    [Fact]
    public async Task Reject_TooShortComment_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ApprovalService().RejectAsync(expense.Id, new RejectRequest("Ne", []), CancellationToken.None));

        Assert.Equal("comment", ex.Field); // the website will show the error next to the comment
        // A new context: the old one still holds the failed change, but the database did not save it
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Submitted, (await fresh.Expenses.SingleAsync()).Status);
    }

    // ---- Warnings (they do not block the approval) ----

    [Fact]
    public async Task Queue_WarnsAboutBudgetOverrun_ButStillApprovable()
    {
        using var world = new TestWorld(); // the budget of the project is €1000
        var approved = world.AddExpense(world.Colleague, world.Details(amount: 950m, receipt: "CK-1", category: ExpenseCategory.Equipment, document: DocumentType.VatInvoice));
        approved.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        var pending = world.AddExpense(world.Worker, world.Details(amount: 100m, receipt: "CK-2", category: ExpenseCategory.Equipment, document: DocumentType.VatInvoice));
        world.LoginAs(world.Manager, AppRoles.Manager);

        var item = (await world.ApprovalService().GetQueueAsync(CancellationToken.None)).Single(q => q.Id == pending.Id);

        Assert.Contains(item.Warnings, w => w.Code == WarningCode.BudgetExceeded); // 950 + 100 > 1000
        await world.ApprovalService().ApproveAsync(pending.Id, NoComment, CancellationToken.None); // the warning does not block it
    }

    // The edge: a budget of €1000.00 with €950.00 already approved. Exactly 1000.00 is fine, 1000.01 brings a warning
    [Theory]
    [InlineData(50.00, false)]
    [InlineData(50.01, true)]
    public async Task Queue_BudgetLimitBoundary(double pendingAmount, bool warns)
    {
        using var world = new TestWorld();
        var approved = world.AddExpense(world.Colleague, world.Details(amount: 950m, receipt: "CK-1", category: ExpenseCategory.Equipment, document: DocumentType.VatInvoice));
        approved.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.AddExpense(world.Worker, world.Details(amount: (decimal)pendingAmount, receipt: "CK-2", category: ExpenseCategory.Equipment, document: DocumentType.VatInvoice));
        world.LoginAs(world.Manager, AppRoles.Manager);

        var item = (await world.ApprovalService().GetQueueAsync(CancellationToken.None)).Single();

        Assert.Equal(warns, item.Warnings.Any(w => w.Code == WarningCode.BudgetExceeded));
    }

    [Fact]
    public async Task Queue_WarnsAboutPossibleDuplicate_OfAnotherEmployee()
    {
        using var world = new TestWorld();
        var first = world.AddExpense(world.Worker, world.Details(amount: 50m, receipt: "CK-1"));
        world.AddExpense(world.Colleague, world.Details(amount: 50m, receipt: "CK-2")); // the same amount, vendor and day
        world.LoginAs(world.Manager, AppRoles.Manager);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        Assert.All(queue, q => Assert.Contains(q.Warnings, w => w.Code == WarningCode.PossibleDuplicate));
        Assert.Contains(queue, q => q.Id == first.Id);
    }

    [Theory]
    [InlineData(ExpenseCategory.Fuel, 150.01, true)]   // the limit for fuel is €150
    [InlineData(ExpenseCategory.Fuel, 150.00, false)]
    [InlineData(ExpenseCategory.Meals, 100.01, true)] // €100 for other categories
    [InlineData(ExpenseCategory.Meals, 100.00, false)]
    public async Task Queue_WarnsAboutCashReceiptOverLimit(ExpenseCategory category, double amount, bool warns)
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker, world.Details(amount: (decimal)amount, category: category, document: DocumentType.CashReceipt));
        world.LoginAs(world.Manager, AppRoles.Manager);

        var item = (await world.ApprovalService().GetQueueAsync(CancellationToken.None)).Single();

        Assert.Equal(warns, item.Warnings.Any(w => w.Code == WarningCode.CashReceiptOverLimit));
    }
}

// Tests with a new context, as in a real request: they catch a missing Include.
public class FreshContextTests
{
    [Fact]
    public async Task Approve_LoadsReceiptsItself_WithFreshContext()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // the document was saved through another context
        world.LoginAs(world.Manager, AppRoles.Manager);
        await using var fresh = world.FreshDb();
        var service = new Application.Services.ApprovalService(fresh, world.User, world.Audit, world.Time, new Application.Services.ExpenseWarningCalculator(fresh));

        // Without .Include(e => e.Receipts) the list of documents would be empty, and approval would wrongly say "no document"
        await service.ApproveAsync(expense.Id, new ApproveRequest((string?)null, []), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Approved, (await world.FreshDb().Expenses.SingleAsync()).Status);
    }

    [Fact]
    public async Task MarkPaid_LoadsApprovalsItself_WithFreshContext()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Manager, AppRoles.Accountant); // the manager who approved it tries to pay it
        await using var fresh = world.FreshDb();
        var service = new Application.Services.PaymentService(
            fresh, world.User, new Application.Services.PayerRules(fresh, world.User, world.Directory), world.Audit, world.Time, new Application.Services.ExpenseWarningCalculator(fresh));

        // Without .Include(e => e.Approvals) the system would not know who approved it and would let them pay (four eyes bypassed)
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.MarkPaidAsync(expense.Id, new PaymentRequest("PAV-2026-1", []), CancellationToken.None));
    }

    [Fact]
    public async Task Approve_WithStaleRowVersion_IsConflict() // another user has just changed the expense
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ApprovalService().ApproveAsync(expense.Id, new ApproveRequest(null, [9, 9]), CancellationToken.None));
        // A new context: the old one still holds the failed change, but the database did not save it
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Submitted, (await fresh.Expenses.SingleAsync()).Status);
    }
}
