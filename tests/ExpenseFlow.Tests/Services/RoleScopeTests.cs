using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Prieigos matrica: servisas pats tikrina vaidmenį, net jei valdiklio atributas būtų pamirštas.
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
    [InlineData(AppRoles.Darbuotojas)]
    [InlineData(AppRoles.Vadovas)]
    public async Task Vendors_WorkerAndManager_CannotList(string role)
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, role);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VendorService(world.Db, world.User).ListAsync(null, null, Ct));
    }

    [Fact]
    public async Task Vendors_Administrator_CanListButNotDelete()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = new VendorService(world.Db, world.User);

        Assert.NotEmpty(await service.ListAsync(null, null, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(world.Vendor.Id, Ct));
    }

    [Fact]
    public async Task Projects_Administrator_CannotCreate()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        var request = new ExpenseFlow.Application.Contracts.ProjectRequest(
            "PRJ-2026-777", "Naujas", "Klientas", 500m, new DateOnly(2026, 1, 1), null, true, world.Manager.Id);
        await Assert.ThrowsAsync<ForbiddenException>(() => new ProjectService(world.Db, world.User, world.Directory).CreateAsync(request, Ct));
    }

    [Fact]
    public async Task Employees_AccountantAndManager_Forbidden()
    {
        using var world = new TestWorld();

        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        await Assert.ThrowsAsync<ForbiddenException>(() => world.EmployeeService().ListAsync(null, null, Ct));

        world.LoginAs(world.Manager, AppRoles.Vadovas);
        await Assert.ThrowsAsync<ForbiddenException>(() => world.EmployeeService().GetAsync(world.Worker.Id, Ct));
    }

    [Fact]
    public async Task Employees_Administrator_CanList()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        Assert.NotEmpty(await world.EmployeeService().ListAsync(null, null, Ct));
    }

    [Fact]
    public async Task ListAll_Worker_Forbidden_AccountantAndAdmin_Allowed()
    {
        using var world = new TestWorld();
        var filter = new ExpenseFlow.Application.Contracts.AllExpensesFilter(null, null, null, null, null, null);

        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        await Assert.ThrowsAsync<ForbiddenException>(() => new ExpenseQueryService(world.Db, world.User).ListAllAsync(filter, Ct));

        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        await new ExpenseQueryService(world.Db, world.User).ListAllAsync(filter, Ct);

        world.LoginAs(world.Admin, AppRoles.Administratorius);
        await new ExpenseQueryService(world.Db, world.User).ListAllAsync(filter, Ct);
    }

    [Fact]
    public async Task Vendors_DeactivatedEmployee_LosesRole()
    {
        // Deaktyvuotas buhalteris su dar galiojančiu slapuku nieko negali (R16, R20)
        using var world = new TestWorld();
        world.Accountant.IsActive = false;
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VendorService(world.Db, world.User).ListAsync(null, null, Ct));
    }
}
