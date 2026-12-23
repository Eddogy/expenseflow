using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Reading expenses: who sees what.
public class ExpenseReadTests
{
    private static readonly ExpenseFilter NoFilter = new(null, null, null, null);

    // ---- "My expenses" ----

    [Fact]
    public async Task ListMine_ReturnsOnlyOwnExpenses_NewestFirst()
    {
        using var world = new TestWorld();
        var older = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-5), receipt: "CK-1"));
        var newer = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-1), receipt: "CK-2"));
        world.AddExpense(world.Colleague); // somebody else's: must not get into the list
        world.LoginAs(world.Worker, AppRoles.Employee);

        var page = await world.ExpenseService().ListMineAsync(NoFilter, CancellationToken.None);

        Assert.Equal(2, page.TotalCount);
        Assert.Equal([newer.Id, older.Id], page.Items.Select(i => i.Id)); // the newest first
    }

    [Fact]
    public async Task ListMine_FiltersByStatus()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker, world.Details(receipt: "CK-1"));
        var rejected = world.AddExpense(world.Worker, world.Details(receipt: "CK-2"));
        rejected.Reject(world.Manager.Id, "The receipt is missing", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var page = await world.ExpenseService().ListMineAsync(NoFilter with { Status = ExpenseStatus.Rejected }, CancellationToken.None);

        Assert.Single(page.Items);
        Assert.Equal(rejected.Id, page.Items[0].Id);
    }

    [Fact]
    public async Task ListMine_Paging_ReturnsRequestedPage()
    {
        using var world = new TestWorld();
        for (var i = 1; i <= 5; i++)
        {
            world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-i), receipt: $"CK-{i}"));
        }

        world.LoginAs(world.Worker, AppRoles.Employee);

        var page = await world.ExpenseService().ListMineAsync(NoFilter with { Page = 2, PageSize = 2 }, CancellationToken.None);

        Assert.Equal(5, page.TotalCount); // 5 in total, but only 2 on this page
        Assert.Equal(2, page.Items.Count);
    }

    [Fact]
    public async Task ListMine_WithoutLinkedEmployee_Throws403()
    {
        using var world = new TestWorld();
        world.User.Clear(); // the account is not linked with an employee yet

        await Assert.ThrowsAsync<ForbiddenException>(() => world.ExpenseService().ListMineAsync(NoFilter, CancellationToken.None));
    }

    // ---- One expense: who sees what ----

    [Fact]
    public async Task Get_OwnExpense_ReturnsDetailsAndEditPermission()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Employee);

        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);

        Assert.Equal("Paulius Jankauskas", details.EmployeeName);
        Assert.Equal("Oktana, UAB", details.VendorName);
        Assert.Single(details.Receipts);
        Assert.True(details.Permissions.CanEdit);
        Assert.False(details.Permissions.CanApprove); // cannot approve one's own expense
    }

    [Fact]
    public async Task Get_ColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Colleague);
        world.LoginAs(world.Worker, AppRoles.Employee);

        // a 404 and not a 403: we do not reveal that such an expense exists
        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_ManagerSeesSubordinate_AndCanApprove()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);

        Assert.True(details.Permissions.CanApprove);
        Assert.True(details.Permissions.CanViewReceipts);
        Assert.False(details.Permissions.CanEdit); // not this person's expense
    }

    [Fact]
    public async Task Get_OtherManager_CannotSeeForeignDepartment()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // Paulius works for Eglė and not for Mantas
        world.LoginAs(world.OtherManager, AppRoles.Manager);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_Administrator_CannotSeeOthersExpenses()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Admin, AppRoles.Administrator);

        // The administrator manages accounts and employees but does not see financial data (least privilege)
        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_Administrator_SeesOwnExpense()
    {
        using var world = new TestWorld();
        var own = world.AddExpense(world.Admin); // the administrator is an employee too and can submit expenses
        world.LoginAs(world.Admin, AppRoles.Administrator);

        var details = await world.ExpenseService().GetAsync(own.Id, CancellationToken.None);

        Assert.True(details.Permissions.CanEdit);
    }

    [Fact]
    public async Task ListMine_Administrator_SeesOnlyOwn()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker);
        world.LoginAs(world.Admin, AppRoles.Administrator);

        var page = await world.ExpenseService().ListMineAsync(NoFilter, CancellationToken.None);

        Assert.Empty(page.Items);
    }

    // ---- A role is required ----

    [Fact]
    public async Task EveryAction_WithoutAnyRole_Throws403()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker); // a linked employee without a role, still waiting for the administrator
        var service = world.ExpenseService();

        await Assert.ThrowsAsync<ForbiddenException>(() => service.ListMineAsync(NoFilter, CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(expense.Id, CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.CreateAsync(world.Request(receipt: "CK-9"), CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.UpdateAsync(expense.Id, world.UpdateRequest(receipt: "CK-9"), CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_AccountantCanPay_OnlyApprovedExpense()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        var before = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);
        Assert.False(before.Permissions.CanPay); // not approved yet

        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();

        var after = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);
        Assert.True(after.Permissions.CanPay);
        Assert.Single(after.Approvals);
        Assert.Equal("Eglė Petrauskienė", after.Approvals[0].ApproverName);
    }

    [Fact]
    public async Task Get_DeactivatedEmployee_SeesNothing()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.Worker.IsActive = false;
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        // An inactive employee, although still signed in, has no rights: 403
        await Assert.ThrowsAsync<ForbiddenException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }
}
