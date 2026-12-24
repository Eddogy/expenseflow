using ExpenseFlow.Application.Common;
using ExpenseFlow.Tests.Support;
using Microsoft.AspNetCore.Identity;

namespace ExpenseFlow.Tests.Services;

// Rules for changing roles: only for a linked account, not one's own and not the last administrator's.
public class AdminUserServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static async Task<IdentityUser> AddStrangerAsync(IdentityWorld identity, string email)
    {
        var stranger = new IdentityUser { UserName = email, Email = email };
        await identity.Users.CreateAsync(stranger, IdentityWorld.Password);
        return stranger;
    }

    [Fact]
    public async Task NonAdministrator_IsForbidden()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Accountant, AppRoles.Accountant);

        await Assert.ThrowsAsync<ForbiddenException>(() => identity.Admin().ListAsync(Ct));
    }

    [Fact]
    public async Task SetRoles_AccountNotLinkedToEmployee_IsRefused()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var stranger = await AddStrangerAsync(identity, "svetimas@logitera.lt");

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(stranger.Id, [AppRoles.Employee], Ct));

        Assert.Equal("roles", error.Field);
    }

    [Fact]
    public async Task SetRoles_AdministratorCannotRemoveOwnAdministratorRole()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var me = await identity.AddAccountAsync(world.Admin, AppRoles.Administrator);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(me.Id, [AppRoles.Employee], Ct));
    }

    [Fact]
    public async Task SetRoles_CannotRemoveLastActiveAdministrator()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        // Greta is the only active administrator, and the signed-in one (Lukas) is inactive
        var lukas = await identity.AddAccountAsync(world.Admin, AppRoles.Administrator, AppRoles.Employee);
        var greta = await identity.AddAccountAsync(world.Colleague, AppRoles.Administrator);
        world.Admin.IsActive = false;
        await world.Db.SaveChangesAsync(Ct);
        world.LoginAs(world.Colleague, AppRoles.Administrator);
        _ = lukas;

        // Lukas can lose the role (Greta stays), but Greta cannot: she would be the last active one
        await identity.Admin().SetRolesAsync(lukas.Id, [AppRoles.Employee], Ct);
        world.LoginAs(world.Director, AppRoles.Administrator);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(greta.Id, [AppRoles.Employee], Ct));
    }

    [Fact]
    public async Task SetRoles_CannotRemoveManagerRole_WhileHavingSubordinates()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administrator);
        await identity.AddAccountAsync(world.Admin, AppRoles.Administrator);
        var manager = await identity.AddAccountAsync(world.Manager, AppRoles.Manager, AppRoles.Employee); // Eglė has people in her team

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(manager.Id, [AppRoles.Employee], Ct));
    }

    [Fact]
    public async Task SetRoles_AddsRoleToLinkedActiveEmployee_AndAudits()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administrator);
        await identity.AddAccountAsync(world.Admin, AppRoles.Administrator);
        var worker = await identity.AddAccountAsync(world.Worker, AppRoles.Employee);

        await identity.Admin().SetRolesAsync(worker.Id, [AppRoles.Employee, AppRoles.Accountant], Ct);

        Assert.True(await identity.Users.IsInRoleAsync(worker, AppRoles.Accountant));
        Assert.Contains(world.Db.AuditLogs.Local, a => a.Action == AuditActions.RolesChanged);
    }

    [Fact]
    public async Task SetRoles_AccountantAndAdministratorTogether_IsRefused()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administrator);
        var worker = await identity.AddAccountAsync(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(worker.Id, [AppRoles.Accountant, AppRoles.Administrator], Ct));

        Assert.Equal([AppRoles.Employee], await identity.Users.GetRolesAsync(worker));
    }

    [Fact]
    public async Task LinkEmployee_AlreadyLinkedToAnotherAccount_IsConflict()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administrator);
        await identity.AddAccountAsync(world.Admin, AppRoles.Administrator);
        await identity.AddAccountAsync(world.Worker, AppRoles.Employee);
        var stranger = await AddStrangerAsync(identity, "naujas@logitera.lt");

        await Assert.ThrowsAsync<ConflictException>(() =>
            identity.Admin().LinkEmployeeAsync(stranger.Id, world.Worker.Id, Ct));
    }
}
