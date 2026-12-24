using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Auth;

/// <summary>Checks the password, counts failures for the lockout and refuses an inactive employee.</summary>
public sealed class SignInGuard(
    UserManager<IdentityUser> users,
    SignInManager<IdentityUser> signIn,
    IAppDbContext db,
    ILogger<SignInGuard> logger)
{
    // One message for all cases, so that it does not reveal whether an email is registered
    private const string InvalidCredentials = "Wrong email or password.";

    // A fake hash for an unknown email: the answer takes the same time, so timing does not reveal whether the account exists
    private static string? _dummyHash;

    public async Task<IdentityUser> CheckPasswordAsync(string email, string password)
    {
        var user = await users.FindByEmailAsync(email.Trim());
        if (user is null)
        {
            var dummyUser = new IdentityUser();
            _dummyHash ??= users.PasswordHasher.HashPassword(dummyUser, Guid.NewGuid().ToString("N"));
            users.PasswordHasher.VerifyHashedPassword(dummyUser, _dummyHash, password);
            logger.LogWarning("Failed sign-in: no such account.");
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        // Every failure counts towards the lockout
        var result = await signIn.CheckPasswordSignInAsync(user, password, lockoutOnFailure: true);
        if (result.IsLockedOut)
        {
            logger.LogWarning("Account locked: {UserId}", user.Id);
            // The same message: "locked" would reveal that the account exists
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        if (!result.Succeeded)
        {
            logger.LogWarning("Failed sign-in: {UserId}", user.Id);
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        // The password is right, but the employee may be inactive
        if (!await IsAllowedAsync(user))
        {
            throw new ForbiddenException("You cannot sign in: the employee is deactivated. Ask your administrator.");
        }

        return user;
    }

    /// <summary>The account is not locked and the employee is active. Checked when a JWT is refreshed too, otherwise an inactive
    /// employee could extend the session for 14 more days.</summary>
    public async Task<bool> IsAllowedAsync(IdentityUser user)
    {
        if (await users.IsLockedOutAsync(user))
        {
            return false;
        }

        var employee = await db.Employees.AsNoTracking()
            .Where(e => e.IdentityUserId == user.Id)
            .Select(e => new { e.IsActive })
            .FirstOrDefaultAsync();
        return employee is not { IsActive: false };
    }
}
