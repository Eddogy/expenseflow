using Microsoft.AspNetCore.Identity;

namespace ExpenseFlow.Api.Auth;

/// <summary>Išversti tik dažniausi Identity pranešimai (slaptažodis, el. paštas); retesni lieka angliški.</summary>
public sealed class LithuanianIdentityErrorDescriber : IdentityErrorDescriber
{
    public override IdentityError PasswordTooShort(int length) =>
        new() { Code = nameof(PasswordTooShort), Description = $"Slaptažodis turi būti bent {length} simbolių." };

    public override IdentityError PasswordRequiresDigit() =>
        new() { Code = nameof(PasswordRequiresDigit), Description = "Slaptažodyje turi būti bent vienas skaitmuo." };

    public override IdentityError PasswordRequiresUpper() =>
        new() { Code = nameof(PasswordRequiresUpper), Description = "Slaptažodyje turi būti bent viena didžioji raidė." };

    public override IdentityError PasswordRequiresLower() =>
        new() { Code = nameof(PasswordRequiresLower), Description = "Slaptažodyje turi būti bent viena mažoji raidė." };

    public override IdentityError PasswordRequiresNonAlphanumeric() =>
        new() { Code = nameof(PasswordRequiresNonAlphanumeric), Description = "Slaptažodyje turi būti bent vienas specialusis simbolis." };

    // Tas pats tekstas abiem, nes naudotojo vardas = el. paštas
    public override IdentityError DuplicateEmail(string email) =>
        new() { Code = nameof(DuplicateEmail), Description = "Paskyra su tokiu el. paštu jau yra." };

    public override IdentityError DuplicateUserName(string userName) =>
        new() { Code = nameof(DuplicateUserName), Description = "Paskyra su tokiu el. paštu jau yra." };

    public override IdentityError InvalidEmail(string? email) =>
        new() { Code = nameof(InvalidEmail), Description = "Neteisingas el. pašto adresas." };

    // Identity naudotojo varde leidžia tik lotyniškas raides, skaitmenis ir . _ - + @
    public override IdentityError InvalidUserName(string? userName) =>
        new() { Code = nameof(InvalidUserName), Description = "El. pašto adrese gali būti tik lotyniškos raidės (be ą, č, ę…), skaitmenys ir ženklai „.“, „_“, „-“, „+“." };
}
