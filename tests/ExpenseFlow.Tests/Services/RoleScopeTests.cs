using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// The access matrix: the service checks the role itself, even if the attribute of a controller were forgotten.
public class RoleScopeTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    [Fact]
    public async Task Vendors_NotLoggedIn_Forbidden()
    {
        using var world = new TestWorld();
        world.User.Clear();

        await Assert.ThrowsAsync<ForbiddenException>(() => new VendorService(world.Db, world.User).ListAsync(null, null, Ct));
    }

    [Theory]
    [InlineData(AppRoles.Employee)]
    [InlineData(AppRoles.Manager)]
    public async Task Vendors_WorkerAndManager_CannotList(string role)
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, role);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VendorService(world.Db, world.User).ListAsync(null, null, Ct));
    }

    [Fact]
    public async Task Administrator_HasNoAccessToFinanceData() // manages people, so vendors, projects and expenses are not needed
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var vendors = new VendorService(world.Db, world.User);
        var projects = new ProjectService(world.Db, world.User, world.Directory);
        var filter = new ExpenseFlow.Application.Contracts.AllExpensesFilter(null, null, null, null, null, null);

        await Assert.ThrowsAsync<ForbiddenException>(() => vendors.ListAsync(null, null, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => vendors.GetAsync(world.Vendor.Id, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => vendors.DeleteAsync(world.Vendor.Id, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => projects.ListAsync(null, null, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => projects.GetAsync(1, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => new ExpenseQueryService(world.Db, world.User).ListAllAsync(filter, Ct));
    }

    [Fact]
    public async Task Projects_Administrator_CannotCreate()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        var request = new ExpenseFlow.Application.Contracts.ProjectRequest(
            "PRJ-2026-777", "Naujas", "Klientas", 500m, new DateOnly(2026, 1, 1), null, true, world.Manager.Id);
        await Assert.ThrowsAsync<ForbiddenException>(() => new ProjectService(world.Db, world.User, world.Directory).CreateAsync(request, Ct));
    }

    [Fact]
    public async Task Employees_AccountantAndManager_Forbidden()
    {
        using var world = new TestWorld();

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        await Assert.ThrowsAsync<ForbiddenException>(() => world.EmployeeService().ListAsync(null, null, Ct));

        world.LoginAs(world.Manager, AppRoles.Manager);
        await Assert.ThrowsAsync<ForbiddenException>(() => world.EmployeeService().GetAsync(world.Worker.Id, Ct));
    }

    [Fact]
    public async Task Employees_Administrator_CanList()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        Assert.NotEmpty(await world.EmployeeService().ListAsync(null, null, Ct));
    }

    [Fact]
    public async Task ListAll_OnlyAccountant()
    {
        using var world = new TestWorld();
        var filter = new ExpenseFlow.Application.Contracts.AllExpensesFilter(null, null, null, null, null, null);

        world.LoginAs(world.Worker, AppRoles.Employee);
        await Assert.ThrowsAsync<ForbiddenException>(() => new ExpenseQueryService(world.Db, world.User).ListAllAsync(filter, Ct));

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        await new ExpenseQueryService(world.Db, world.User).ListAllAsync(filter, Ct);
    }

    [Fact]
    public async Task Vendors_DeactivatedEmployee_LosesRole()
    {
        // An inactive accountant with a cookie that is still valid can do nothing
        using var world = new TestWorld();
        world.Accountant.IsActive = false;
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VendorService(world.Db, world.User).ListAsync(null, null, Ct));
    }
}
