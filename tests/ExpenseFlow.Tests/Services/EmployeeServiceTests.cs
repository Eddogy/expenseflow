using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Darbuotojų taisyklės: el. paštas, vadovų grandinė be ciklo, trynimas.
public class EmployeeServiceTests
{
    private static EmployeeRequest Request(string email = "naujas@expenseflow.lt", int? managerId = null,
        bool active = true, string first = "Naujas", string last = "Darbuotojas") =>
        new(first, last, email, "+37060000001", "Specialistas", "Pardavimai", "LT323456789012345678",
            new DateOnly(2024, 1, 1), active, managerId);

    [Fact]
    public async Task Create_Valid_SavesAndReturnsManagerName()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();

        var created = await service.CreateAsync(Request(managerId: world.Manager.Id), CancellationToken.None);

        Assert.Equal(world.Manager.FullName, created.ManagerName);
        Assert.False(created.HasAccount); // paskyros dar nėra
    }

    [Fact]
    public async Task Create_IbanWithWrongCheckDigits_IsFieldError() // perrašymo klaida pagaunama įvedant, ne banke
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var request = Request() with { Iban = "LT323456789012345679" }; // pakeistas paskutinis skaitmuo

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => world.EmployeeService().CreateAsync(request, CancellationToken.None));

        Assert.Equal("iban", ex.Field);
        Assert.DoesNotContain(world.Db.Employees, e => e.Email == "naujas@expenseflow.lt"); // niekas neįrašyta
    }

    [Fact]
    public async Task Create_LowercasesEmail()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();

        var created = await service.CreateAsync(Request(email: "  Naujas@ExpenseFlow.LT "), CancellationToken.None);

        Assert.Equal("naujas@expenseflow.lt", created.Email);
    }

    [Fact]
    public async Task Create_SameEmail_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        await service.CreateAsync(Request(), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(), CancellationToken.None));

        Assert.Equal("email", ex.Field);
    }

    [Fact]
    public async Task Update_OwnEmailAgain_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        // Savo paties el. paštas nelaikomas dublikatu
        var updated = await service.UpdateAsync(created.Id, Request(first: "Pakeistas"), CancellationToken.None);

        Assert.Equal("Pakeistas", updated.FirstName);
    }

    [Fact]
    public async Task Update_OwnManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(created.Id, Request(managerId: created.Id), CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Update_ManagerWhoIsSubordinate_ThrowsCycle()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        // Direktorius → Eglė → Paulius. Direktoriaus vadovu paskyrus Paulių, grandinė užsidarytų ratu
        var request = Request(managerId: world.Worker.Id, email: world.Director.Email, first: "Tomas", last: "Kazlauskas");

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(world.Director.Id, request, CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Create_InactiveManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        var inactive = await service.CreateAsync(Request(email: "buves@expenseflow.lt", active: false), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(managerId: inactive.Id), CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Create_UnknownManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();

        await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(managerId: 99999), CancellationToken.None));
    }

    [Fact]
    public async Task Update_DeactivatingManagerWithActiveSubordinates_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        // Eglė (world.Manager) turi aktyvių pavaldinių: ją deaktyvuoti negalima
        var request = Request(email: world.Manager.Email, active: false, first: "Eglė", last: "Petrauskienė", managerId: world.Director.Id);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(world.Manager.Id, request, CancellationToken.None));

        Assert.Equal("isActive", ex.Field);
    }

    [Fact]
    public async Task Update_DeactivatingEmployeeWithoutSubordinatesOrProjects_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        var updated = await service.UpdateAsync(created.Id, Request(active: false), CancellationToken.None);

        Assert.False(updated.IsActive);
    }

    [Fact]
    public async Task Delete_EmployeeWithExpenses_IsConflict()
    {
        using var world = new TestWorld();
        world.AddExpense(); // autorius – world.Worker
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(world.Worker.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_ManagerWithSubordinates_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(world.Manager.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_EmployeeWithoutRelations_RemovesIt()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        await service.DeleteAsync(created.Id, CancellationToken.None);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(created.Id, CancellationToken.None));
    }

    [Fact]
    public async Task List_FiltersByActiveAndSearch()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var service = world.EmployeeService();
        await service.CreateAsync(Request(email: "buves@expenseflow.lt", active: false, first: "Buvęs", last: "Darbuotojas"), CancellationToken.None);

        var active = await service.ListAsync(true, null, CancellationToken.None);
        var search = await service.ListAsync(null, "Buvęs", CancellationToken.None);

        Assert.DoesNotContain(active, e => e.FirstName == "Buvęs");
        Assert.Single(search);
    }
}
