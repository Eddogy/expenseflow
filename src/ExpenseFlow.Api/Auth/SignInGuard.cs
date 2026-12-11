using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Auth;

/// <summary>Slaptažodžio patikra su užrakinimu ir deaktyvuoto darbuotojo patikra (A07, NF17, R16).</summary>
public sealed class SignInGuard(
    UserManager<IdentityUser> users,
    SignInManager<IdentityUser> signIn,
    IAppDbContext db,
    ILogger<SignInGuard> logger)
{
    // Vienas pranešimas visiems atvejams: pagal jį nesužinosi, ar el. paštas užregistruotas
    private const string InvalidCredentials = "Neteisingas el. paštas arba slaptažodis.";

    // Netikra maiša nežinomam el. paštui: atsakymo laikas toks pat, todėl pagal jį neatspėsi, ar paskyra yra
    private static string? _dummyHash;

    public async Task<IdentityUser> CheckPasswordAsync(string email, string password)
    {
        var user = await users.FindByEmailAsync(email.Trim());
        if (user is null)
        {
            var dummyUser = new IdentityUser();
            _dummyHash ??= users.PasswordHasher.HashPassword(dummyUser, Guid.NewGuid().ToString("N"));
            users.PasswordHasher.VerifyHashedPassword(dummyUser, _dummyHash, password);
            logger.LogWarning("Nesėkmingas prisijungimas: paskyra nerasta.");
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        // Kiekviena klaida skaičiuojama užrakinimui (NF17)
        var result = await signIn.CheckPasswordSignInAsync(user, password, lockoutOnFailure: true);
        if (result.IsLockedOut)
        {
            logger.LogWarning("Paskyra užrakinta: {UserId}", user.Id);
            // Tas pats pranešimas: „užrakinta“ išduotų, kad paskyra yra (A07)
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        if (!result.Succeeded)
        {
            logger.LogWarning("Nesėkmingas prisijungimas: {UserId}", user.Id);
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        // Slaptažodis teisingas, bet darbuotojas gali būti deaktyvuotas (R16)
        if (!await IsAllowedAsync(user))
        {
            throw new ForbiddenException("Prisijungti negalima: darbuotojas deaktyvuotas. Kreipkitės į administratorių.");
        }

        return user;
    }

    /// <summary>Paskyra neužrakinta, o darbuotojas aktyvus (R16). Tikrinama ir atnaujinant JWT, kitaip deaktyvuotas
    /// darbuotojas dar 14 d. galėtų pratęsti sesiją.</summary>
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
