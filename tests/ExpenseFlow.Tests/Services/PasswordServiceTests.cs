using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

public class PasswordServiceTests
{
    private const string NewPassword = "Naujas456!";
    private static readonly CancellationToken Ct = CancellationToken.None;

    [Fact]
    public async Task Change_WithCurrentPassword_Works_AndEndsOtherSessions()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        var account = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await identity.Passwords().ChangeAsync(new ChangePasswordRequest(IdentityWorld.Password, NewPassword), Ct);

        Assert.True(await identity.Users.CheckPasswordAsync(account, NewPassword));
        Assert.Contains(account.Id, world.Sessions.Invalidated);
        Assert.Contains(world.Db.AuditLogs.Local, a => a.Action == AuditActions.PasswordChanged);
    }

    [Fact]
    public async Task Change_WrongCurrentPassword_FiveTimes_LocksTheAccount()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        var account = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        for (var i = 0; i < 5; i++)
        {
            var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                identity.Passwords().ChangeAsync(new ChangePasswordRequest("Neteisingas1!", NewPassword), Ct));
            Assert.Equal("currentPassword", error.Field);
        }

        Assert.True(await identity.Users.IsLockedOutAsync(account));
        Assert.True(await identity.Users.CheckPasswordAsync(account, IdentityWorld.Password)); // unchanged
    }

    [Fact]
    public async Task ResetLink_WorksOnce_AndUnlocksTheAccount()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        var account = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        await identity.Users.SetLockoutEndDateAsync(account, DateTimeOffset.UtcNow.AddMinutes(10));
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        var link = await identity.Passwords().CreateResetLinkAsync(account.Id, Ct);
        await identity.Passwords().ResetAsync(new ResetPasswordRequest(link.UserId, link.Token, NewPassword), Ct);

        Assert.True(await identity.Users.CheckPasswordAsync(account, NewPassword));
        Assert.False(await identity.Users.IsLockedOutAsync(account));
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Passwords().ResetAsync(new ResetPasswordRequest(link.UserId, link.Token, "Trecias789!"), Ct));
    }

    [Fact]
    public async Task ResetLink_OfOneAccount_DoesNotOpenAnother()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        var worker = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        var director = await identity.AddAccountAsync(world.Director, AppRoles.Vadovas);
        world.LoginAs(world.Admin, AppRoles.Administratorius);
        var link = await identity.Passwords().CreateResetLinkAsync(worker.Id, Ct);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            identity.Passwords().ResetAsync(new ResetPasswordRequest(director.Id, link.Token, NewPassword), Ct));

        Assert.True(await identity.Users.CheckPasswordAsync(director, IdentityWorld.Password));
    }

    [Fact]
    public async Task ResetLink_OnlyAdministrator_AndNotForThemselves()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        var worker = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        var admin = await identity.AddAccountAsync(world.Admin, AppRoles.Administratorius);

        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        await Assert.ThrowsAsync<ForbiddenException>(() => identity.Passwords().CreateResetLinkAsync(worker.Id, Ct));

        world.LoginAs(world.Admin, AppRoles.Administratorius);
        await Assert.ThrowsAsync<BusinessRuleException>(() => identity.Passwords().CreateResetLinkAsync(admin.Id, Ct));
    }
}
