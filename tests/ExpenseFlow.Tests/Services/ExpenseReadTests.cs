using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Išlaidų skaitymas: kas ką mato.
public class ExpenseReadTests
{
    private static readonly ExpenseFilter NoFilter = new(null, null, null, null);

    // ---- „Mano išlaidos“ ----

    [Fact]
    public async Task ListMine_ReturnsOnlyOwnExpenses_NewestFirst()
    {
        using var world = new TestWorld();
        var older = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-5), receipt: "CK-1"));
        var newer = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-1), receipt: "CK-2"));
        world.AddExpense(world.Colleague); // svetima – į sąrašą patekti negali
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var page = await world.ExpenseService().ListMineAsync(NoFilter, CancellationToken.None);

        Assert.Equal(2, page.TotalCount);
        Assert.Equal([newer.Id, older.Id], page.Items.Select(i => i.Id)); // naujausia pirma
    }

    [Fact]
    public async Task ListMine_FiltersByStatus()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker, world.Details(receipt: "CK-1"));
        var rejected = world.AddExpense(world.Worker, world.Details(receipt: "CK-2"));
        rejected.Reject(world.Manager.Id, "Trūksta čekio", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var page = await world.ExpenseService().ListMineAsync(NoFilter with { Status = ExpenseStatus.Atmesta }, CancellationToken.None);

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

        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var page = await world.ExpenseService().ListMineAsync(NoFilter with { Page = 2, PageSize = 2 }, CancellationToken.None);

        Assert.Equal(5, page.TotalCount); // iš viso 5, bet šiame puslapyje tik 2
        Assert.Equal(2, page.Items.Count);
    }

    [Fact]
    public async Task ListMine_WithoutLinkedEmployee_Throws403()
    {
        using var world = new TestWorld();
        world.User.Clear(); // paskyra dar nesusieta su darbuotoju

        await Assert.ThrowsAsync<ForbiddenException>(() => world.ExpenseService().ListMineAsync(NoFilter, CancellationToken.None));
    }

    // ---- Vienos išlaidos peržiūra: kas ką mato ----

    [Fact]
    public async Task Get_OwnExpense_ReturnsDetailsAndEditPermission()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);

        Assert.Equal("Paulius Jankauskas", details.EmployeeName);
        Assert.Equal("Oktana, UAB", details.VendorName);
        Assert.Single(details.Receipts);
        Assert.True(details.Permissions.CanEdit);
        Assert.False(details.Permissions.CanApprove); // savo išlaidos netvirtina
    }

    [Fact]
    public async Task Get_ColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Colleague);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // 404, o ne 403: neatskleidžiame, kad tokia išlaida apskritai yra
        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_ManagerSeesSubordinate_AndCanApprove()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var details = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);

        Assert.True(details.Permissions.CanApprove);
        Assert.True(details.Permissions.CanViewReceipts);
        Assert.False(details.Permissions.CanEdit); // ne jo išlaida
    }

    [Fact]
    public async Task Get_OtherManager_CannotSeeForeignDepartment()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // Paulius dirba pas Eglę, o ne pas Mantą
        world.LoginAs(world.OtherManager, AppRoles.Vadovas);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_Administrator_CannotSeeOthersExpenses()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        // Administratorius tvarko paskyras ir darbuotojus, bet finansų duomenų nemato (mažiausių teisių principas)
        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Get_Administrator_SeesOwnExpense()
    {
        using var world = new TestWorld();
        var own = world.AddExpense(world.Admin); // administratorius irgi yra darbuotojas ir gali teikti savo išlaidas
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        var details = await world.ExpenseService().GetAsync(own.Id, CancellationToken.None);

        Assert.True(details.Permissions.CanEdit);
    }

    [Fact]
    public async Task ListMine_Administrator_SeesOnlyOwn()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker);
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        var page = await world.ExpenseService().ListMineAsync(NoFilter, CancellationToken.None);

        Assert.Empty(page.Items);
    }

    // ---- Vaidmuo būtinas ----

    [Fact]
    public async Task EveryAction_WithoutAnyRole_Throws403()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker); // susietas darbuotojas be vaidmens, dar laukia administratoriaus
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
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        var before = await world.ExpenseService().GetAsync(expense.Id, CancellationToken.None);
        Assert.False(before.Permissions.CanPay); // dar nepatvirtinta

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
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // Deaktyvuotas darbuotojas, nors dar „prisijungęs“, neturi jokių teisių: 403
        await Assert.ThrowsAsync<ForbiddenException>(() => world.ExpenseService().GetAsync(expense.Id, CancellationToken.None));
    }
}
