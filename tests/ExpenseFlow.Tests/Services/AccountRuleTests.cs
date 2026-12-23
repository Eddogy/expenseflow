using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Accounts and employees: ending sessions, making oneself inactive, the manager role.
public class AccountRuleTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static EmployeeRequest Request(string email, int? managerId = null, bool active = true) =>
        new("Naujas", "Darbuotojas", email, "+37060000001", "Specialistas", "Pardavimai", "LT323456789012345678",
            new DateOnly(2024, 1, 1), active, managerId);

    [Fact]
    public async Task Deactivate_EmployeeWithAccount_InvalidatesSessions()
    {
        using var world = new TestWorld();
        world.GiveRole(world.Colleague, AppRoles.Employee); // Greta has an account
        world.LoginAs(world.Admin, AppRoles.Administrator);

        await world.EmployeeService().UpdateAsync(world.Colleague.Id,
            Request(world.Colleague.Email, world.Colleague.ManagerId, active: false), Ct);

        Assert.Contains($"user-{world.Colleague.Id}", world.Sessions.Invalidated);
    }

    [Fact]
    public async Task Deactivate_EmployeeWithoutAccount_DoesNotTouchSessions()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        await world.EmployeeService().UpdateAsync(world.Colleague.Id,
            Request(world.Colleague.Email, world.Colleague.ManagerId, active: false), Ct);

        Assert.Empty(world.Sessions.Invalidated);
    }

    [Fact]
    public async Task Deactivate_Yourself_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.EmployeeService().UpdateAsync(world.Admin.Id, Request(world.Admin.Email, world.Admin.ManagerId, active: false), Ct));

        Assert.Equal("isActive", error.Field);
    }

    [Fact]
    public async Task Delete_EmployeeWithAccount_RevokesAccess()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var service = world.EmployeeService();
        var created = await service.CreateAsync(Request("naujas@logitera.lt"), Ct);
        var employee = world.Db.Employees.Single(e => e.Id == created.Id);
        world.GiveRole(employee, AppRoles.Employee);

        await service.DeleteAsync(created.Id, Ct);

        Assert.Contains($"user-{created.Id}", world.Sessions.Revoked);
    }

    [Fact]
    public async Task Create_ManagerWithoutManagerRole_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        // Paulius has an account with the "Employee" role, so he cannot be a manager
        world.GiveRole(world.Worker, AppRoles.Employee);
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.EmployeeService().CreateAsync(Request("naujas@logitera.lt", managerId: world.Worker.Id), Ct));

        Assert.Equal("managerId", error.Field);
    }

    [Fact]
    public async Task Create_ManagerWithoutAccount_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.EmployeeService().CreateAsync(Request("naujas@logitera.lt", managerId: world.Colleague.Id), Ct));
    }
}

// IBAN: masking and the audit of a change
public class IbanRuleTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    [Fact]
    public void Mask_ShowsOnlyCountryAndLastFourDigits()
    {
        Assert.Equal("LT•• •••• •••• •••• 5678", IbanMask.Mask("LT123456789012345678"));
        Assert.Equal("••••", IbanMask.Mask("LT12"));
        Assert.Equal("", IbanMask.Mask("")); // not hidden: there is nothing yet
    }

    [Fact]
    public async Task Queue_ForDirector_MasksIban_ButAccountantSeesIt()
    {
        using var world = new TestWorld();
        world.GiveRole(world.Accountant, AppRoles.Accountant);
        var expense = world.AddExpense(world.Accountant);
        expense.Approve(world.Manager.Id, null, world.Time.GetUtcNow().UtcDateTime);
        world.Db.SaveChanges();
        var iban = world.Accountant.Iban;

        world.LoginAs(world.Director, AppRoles.Manager);
        var asDirector = Assert.Single(await world.PaymentService().GetApprovedAsync(Ct));
        Assert.Equal(IbanMask.Mask(iban), asDirector.Iban);
        Assert.NotEqual(iban, asDirector.Iban);

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var asAccountant = (await world.PaymentService().GetApprovedAsync(Ct)).First(i => i.Id == expense.Id);
        Assert.Equal(iban, asAccountant.Iban);
    }

    [Fact]
    public async Task Update_ChangingIban_IsAudited_WithoutWritingTheIban()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var request = new EmployeeRequest("Greta", "Rimkutė", world.Colleague.Email, "+37060000001", "Specialistė", "Pardavimai",
            "LT189999999999999999", new DateOnly(2020, 1, 1), true, world.Colleague.ManagerId);

        await world.EmployeeService().UpdateAsync(world.Colleague.Id, request, Ct);
        await world.Db.SaveChangesAsync(Ct);

        var entry = Assert.Single(world.Db.AuditLogs, a => a.Action == AuditActions.IbanChanged);
        Assert.Equal(world.Colleague.Id.ToString(), entry.EntityId);
        Assert.Null(entry.Details); // the IBAN itself is not written to the log (GDPR)
    }

    [Fact]
    public async Task Update_SameIban_IsNotAudited()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var c = world.Colleague;
        c.Iban = "LT121000011101001000"; // a real IBAN (with the right check digits), otherwise it would not be saved
        world.Db.SaveChanges();
        var request = new EmployeeRequest(c.FirstName, c.LastName, c.Email, "+37060000001", "Specialistė", "Pardavimai",
            c.Iban, new DateOnly(2020, 1, 1), true, c.ManagerId);

        await world.EmployeeService().UpdateAsync(c.Id, request, Ct);
        await world.Db.SaveChangesAsync(Ct);

        Assert.DoesNotContain(world.Db.AuditLogs, a => a.Action == AuditActions.IbanChanged);
    }
}
