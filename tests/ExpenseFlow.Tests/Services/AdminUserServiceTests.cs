using ExpenseFlow.Application.Common;
using ExpenseFlow.Tests.Support;
using Microsoft.AspNetCore.Identity;

namespace ExpenseFlow.Tests.Services;

// Vaidmenų keitimo taisyklės: tik susietai paskyrai, ne sau ir ne paskutiniam administratoriui (R20).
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
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);

        await Assert.ThrowsAsync<ForbiddenException>(() => identity.Admin().ListAsync(Ct));
    }

    [Fact]
    public async Task SetRoles_AccountNotLinkedToEmployee_IsRefused()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var stranger = await AddStrangerAsync(identity, "svetimas@logitera.lt");

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(stranger.Id, [AppRoles.Darbuotojas], Ct));

        Assert.Equal("roles", error.Field);
    }

    [Fact]
    public async Task SetRoles_AdministratorCannotRemoveOwnAdministratorRole()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var me = await identity.AddAccountAsync(world.Admin, AppRoles.Administratorius);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(me.Id, [AppRoles.Darbuotojas], Ct));
    }

    [Fact]
    public async Task SetRoles_CannotRemoveLastActiveAdministrator()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        // Greta – vienintelė aktyvi administratorė, o prisijungęs administratorius (Lukas) deaktyvuotas
        var lukas = await identity.AddAccountAsync(world.Admin, AppRoles.Administratorius, AppRoles.Darbuotojas);
        var greta = await identity.AddAccountAsync(world.Colleague, AppRoles.Administratorius);
        world.Admin.IsActive = false;
        await world.Db.SaveChangesAsync(Ct);
        world.LoginAs(world.Colleague, AppRoles.Administratorius);
        _ = lukas;

        // Atimti vaidmenį iš Lukaso galima (Greta lieka), bet iš Gretos – ne: ji būtų paskutinė aktyvi
        await identity.Admin().SetRolesAsync(lukas.Id, [AppRoles.Darbuotojas], Ct);
        world.LoginAs(world.Director, AppRoles.Administratorius);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(greta.Id, [AppRoles.Darbuotojas], Ct));
    }

    [Fact]
    public async Task SetRoles_CannotRemoveManagerRole_WhileHavingSubordinates()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        await identity.AddAccountAsync(world.Admin, AppRoles.Administratorius);
        var manager = await identity.AddAccountAsync(world.Manager, AppRoles.Vadovas, AppRoles.Darbuotojas); // Eglė turi pavaldinių

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(manager.Id, [AppRoles.Darbuotojas], Ct));
    }

    [Fact]
    public async Task SetRoles_AddsRoleToLinkedActiveEmployee_AndAudits()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        await identity.AddAccountAsync(world.Admin, AppRoles.Administratorius);
        var worker = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);

        await identity.Admin().SetRolesAsync(worker.Id, [AppRoles.Darbuotojas, AppRoles.Buhalteris], Ct);

        Assert.True(await identity.Users.IsInRoleAsync(worker, AppRoles.Buhalteris));
        Assert.Contains(world.Db.AuditLogs.Local, a => a.Action == AuditActions.RolesChanged);
    }

    [Fact]
    public async Task SetRoles_AccountantAndAdministratorTogether_IsRefused()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var worker = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Admin().SetRolesAsync(worker.Id, [AppRoles.Buhalteris, AppRoles.Administratorius], Ct));

        Assert.Equal([AppRoles.Darbuotojas], await identity.Users.GetRolesAsync(worker));
    }

    [Fact]
    public async Task LinkEmployee_AlreadyLinkedToAnotherAccount_IsConflict()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        await identity.AddAccountAsync(world.Admin, AppRoles.Administratorius);
        await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        var stranger = await AddStrangerAsync(identity, "naujas@logitera.lt");

        await Assert.ThrowsAsync<ConflictException>(() =>
            identity.Admin().LinkEmployeeAsync(stranger.Id, world.Worker.Id, Ct));
    }
}
