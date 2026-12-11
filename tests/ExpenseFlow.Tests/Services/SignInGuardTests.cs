using ExpenseFlow.Application.Common;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Prisijungimo patikra (A07, NF17, R16): vienodas pranešimas, užrakinimas, deaktyvuotas darbuotojas.
public class SignInGuardTests
{
    [Fact]
    public async Task UnknownEmail_AndWrongPassword_GetTheSameMessage()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        var guard = identity.Guard();

        var unknown = await Assert.ThrowsAsync<AuthenticationFailedException>(() => guard.CheckPasswordAsync("nera@expenseflow.lt", "Bandymas123!"));
        var wrong = await Assert.ThrowsAsync<AuthenticationFailedException>(() => guard.CheckPasswordAsync(world.Worker.Email, "Bandymas123!"));

        Assert.Equal(unknown.Message, wrong.Message);
    }

    [Fact]
    public async Task LockedOutAccount_DoesNotRevealThatItExists()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        var guard = identity.Guard();

        for (var i = 0; i < 5; i++)
        {
            await Assert.ThrowsAsync<AuthenticationFailedException>(() => guard.CheckPasswordAsync(world.Worker.Email, "Bandymas123!"));
        }

        // Užrakinta paskyra net su teisingu slaptažodžiu gauna tą patį pranešimą kaip nežinomas el. paštas
        var locked = await Assert.ThrowsAsync<AuthenticationFailedException>(() => guard.CheckPasswordAsync(world.Worker.Email, IdentityWorld.Password));
        var unknown = await Assert.ThrowsAsync<AuthenticationFailedException>(() => guard.CheckPasswordAsync("nera@expenseflow.lt", "Bandymas123!"));
        Assert.Equal(unknown.Message, locked.Message);
    }

    [Fact]
    public async Task CorrectPassword_ReturnsUser()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        var account = await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);

        var user = await identity.Guard().CheckPasswordAsync(world.Worker.Email, IdentityWorld.Password);

        Assert.Equal(account.Id, user.Id);
    }

    [Fact]
    public async Task DeactivatedEmployee_CannotSignIn()
    {
        using var world = new TestWorld();
        using var identity = new IdentityWorld(world);
        await identity.AddAccountAsync(world.Worker, AppRoles.Darbuotojas);
        world.Worker.IsActive = false;
        await world.Db.SaveChangesAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() => identity.Guard().CheckPasswordAsync(world.Worker.Email, IdentityWorld.Password));
    }
}
