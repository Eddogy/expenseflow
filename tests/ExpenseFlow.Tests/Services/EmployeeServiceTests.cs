using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Rules for employees: email, a chain of managers without a circle, deleting.
public class EmployeeServiceTests
{
    private static EmployeeRequest Request(string email = "naujas@logitera.lt", int? managerId = null,
        bool active = true, string first = "Naujas", string last = "Darbuotojas") =>
        new(first, last, email, "+37060000001", "Specialistas", "Pardavimai", "LT323456789012345678",
            new DateOnly(2024, 1, 1), active, managerId);

    [Fact]
    public async Task Create_Valid_SavesAndReturnsManagerName()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();

        var created = await service.CreateAsync(Request(managerId: world.Manager.Id), CancellationToken.None);

        Assert.Equal(world.Manager.FullName, created.ManagerName);
        Assert.False(created.HasAccount); // there is no account yet
    }

    [Fact]
    public async Task Create_IbanWithWrongCheckDigits_IsFieldError() // a typing mistake is caught when entering and not in the bank
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var request = Request() with { Iban = "LT323456789012345679" }; // the last digit is changed

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => world.EmployeeService().CreateAsync(request, CancellationToken.None));

        Assert.Equal("iban", ex.Field);
        Assert.DoesNotContain(world.Db.Employees, e => e.Email == "naujas@logitera.lt"); // nothing was saved
    }

    [Fact]
    public async Task Create_LowercasesEmail()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();

        var created = await service.CreateAsync(Request(email: "  Naujas@Logitera.LT "), CancellationToken.None);

        Assert.Equal("naujas@logitera.lt", created.Email);
    }

    [Fact]
    public async Task Create_SameEmail_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        await service.CreateAsync(Request(), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(), CancellationToken.None));

        Assert.Equal("email", ex.Field);
    }

    [Fact]
    public async Task Update_OwnEmailAgain_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        // One's own email is not a duplicate
        var updated = await service.UpdateAsync(created.Id, Request(first: "Pakeistas"), CancellationToken.None);

        Assert.Equal("Pakeistas", updated.FirstName);
    }

    [Fact]
    public async Task Update_OwnManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(created.Id, Request(managerId: created.Id), CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Update_ManagerWhoIsSubordinate_ThrowsCycle()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        // Director → Eglė → Paulius. With Paulius as the director's manager the chain would close into a circle
        var request = Request(managerId: world.Worker.Id, email: world.Director.Email, first: "Tomas", last: "Kazlauskas");

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(world.Director.Id, request, CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Create_InactiveManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var inactive = await service.CreateAsync(Request(email: "buves@logitera.lt", active: false), CancellationToken.None);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(managerId: inactive.Id), CancellationToken.None));

        Assert.Equal("managerId", ex.Field);
    }

    [Fact]
    public async Task Create_UnknownManager_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();

        await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(Request(managerId: 99999), CancellationToken.None));
    }

    [Fact]
    public async Task Update_DeactivatingManagerWithActiveSubordinates_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        // Eglė (world.Manager) has active people in her team, so she cannot be made inactive
        var request = Request(email: world.Manager.Email, active: false, first: "Eglė", last: "Petrauskienė", managerId: world.Director.Id);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UpdateAsync(world.Manager.Id, request, CancellationToken.None));

        Assert.Equal("isActive", ex.Field);
    }

    [Fact]
    public async Task Update_DeactivatingEmployeeWithoutSubordinatesOrProjects_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        var updated = await service.UpdateAsync(created.Id, Request(active: false), CancellationToken.None);

        Assert.False(updated.IsActive);
    }

    [Fact]
    public async Task Delete_EmployeeWithExpenses_IsConflict()
    {
        using var world = new TestWorld();
        world.AddExpense(); // the author is world.Worker
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(world.Worker.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_ManagerWithSubordinates_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(world.Manager.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_ManagerWhoHasOnlyAskedAQuestion_IsConflict()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var asker = await service.CreateAsync(Request(), CancellationToken.None);
        world.Db.ExpenseMessages.Add(new ExpenseMessage { ExpenseId = expense.Id, AuthorId = asker.Id, Text = "Which trip was it?", SentAt = world.Time.GetUtcNow().UtcDateTime });
        await world.Db.SaveChangesAsync();

        // The question stays in the history of the expense, so its author has to stay too
        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(asker.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_EmployeeWithoutRelations_RemovesIt()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        await service.DeleteAsync(created.Id, CancellationToken.None);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(created.Id, CancellationToken.None));
    }

    [Fact]
    public async Task List_FiltersByActiveAndSearch()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        await service.CreateAsync(Request(email: "buves@logitera.lt", active: false, first: "Buvęs", last: "Darbuotojas"), CancellationToken.None);

        var active = await service.ListAsync(true, null, CancellationToken.None);
        var search = await service.ListAsync(null, "Buvęs", CancellationToken.None);

        Assert.DoesNotContain(active, e => e.FirstName == "Buvęs");
        Assert.Single(search);
    }
}
