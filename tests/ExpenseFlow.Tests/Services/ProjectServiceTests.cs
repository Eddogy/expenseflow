using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Projektų taisyklės: kodas, datos, vadovas, biudžeto panaudojimas, trynimas.
public class ProjectServiceTests
{
    private static ProjectRequest Request(TestWorld world, string code = "PRJ-2026-900", string name = "Naujas projektas",
        decimal budget = 5000m, DateOnly? start = null, DateOnly? end = null, int? managerId = null) =>
        new(code, name, "UAB Klientas", budget, start ?? new DateOnly(2026, 1, 1), end, true, managerId ?? world.Manager.Id);

    [Fact]
    public async Task Create_Valid_SavesProjectWithManagerName()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        var created = await service.CreateAsync(Request(world), CancellationToken.None);

        Assert.Equal("PRJ-2026-900", created.Code);
        Assert.Equal(world.Manager.FullName, created.ManagerName);
        Assert.Equal(0m, created.BudgetUsed);
    }

    [Fact]
    public async Task Create_SameCode_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);
        await service.CreateAsync(Request(world), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(world, name: "Kitas"), CancellationToken.None));

        Assert.Equal("code", ex.Field);
    }

    [Fact]
    public async Task Create_EndBeforeStart_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            service.CreateAsync(Request(world, start: new DateOnly(2026, 6, 1), end: new DateOnly(2026, 5, 1)), CancellationToken.None));

        Assert.Equal("endDate", ex.Field);
    }

    [Fact]
    public async Task Create_UnknownManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            service.CreateAsync(Request(world, managerId: 99999), CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Update_KeepingOwnCode_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);
        var created = await service.CreateAsync(Request(world), CancellationToken.None);

        // Savo paties kodas nelaikomas dublikatu
        var updated = await service.UpdateAsync(created.Id, Request(world, budget: 9000m), CancellationToken.None);

        Assert.Equal(9000m, updated.BudgetLimit);
    }

    [Fact]
    public async Task BudgetUsed_CountsOnlyApprovedAndPaidExpenses()
    {
        using var world = new TestWorld();
        var pending = world.AddExpense(details: world.Details(amount: 100m, receipt: "CK-0001")); // Pateikta – neskaičiuojama
        var approved = world.AddExpense(details: world.Details(amount: 40m, receipt: "CK-0002"));
        world.LoginAs(world.Manager, AppRoles.Vadovas);
        await world.ApprovalService().ApproveAsync(approved.Id, new ApproveRequest("Tinka", []), CancellationToken.None);
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        var project = await service.GetAsync(world.Project.Id, CancellationToken.None);

        // Biudžetą naudoja tik patvirtinta išlaida (40), o pateikta (100) dar ne
        Assert.Equal(40m, project.BudgetUsed);
        Assert.Equal(2, project.ExpenseCount);
        Assert.Equal(ExpenseStatus.Pateikta, (await world.Db.Expenses.FindAsync(pending.Id))!.Status);
    }

    [Fact]
    public async Task NewManager_CanBePutInChargeBeforeHavingAnyoneUnderThem()
    {
        using var world = new TestWorld();
        world.GiveRole(world.Colleague, AppRoles.Vadovas); // just appointed: no subordinates, no projects
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        var options = await service.ListManagerOptionsAsync(CancellationToken.None);
        var created = await service.CreateAsync(Request(world, managerId: world.Colleague.Id), CancellationToken.None);

        Assert.Contains(options, o => o.Id == world.Colleague.Id);
        Assert.Equal(world.Colleague.FullName, created.ManagerName);
    }

    [Fact]
    public async Task Create_ManagerWithoutManagerRole_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            service.CreateAsync(Request(world, managerId: world.Worker.Id), CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Delete_ProjectWithExpenses_IsConflict()
    {
        using var world = new TestWorld();
        world.AddExpense();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(world.Project.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_ProjectWithoutExpenses_RemovesIt()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new ProjectService(world.Db, world.User, world.Directory);
        var created = await service.CreateAsync(Request(world), CancellationToken.None);

        await service.DeleteAsync(created.Id, CancellationToken.None);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(created.Id, CancellationToken.None));
    }
}
