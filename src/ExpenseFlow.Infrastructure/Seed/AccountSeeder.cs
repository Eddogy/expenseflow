using ExpenseFlow.Application.Common;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Testinės paskyros: kiekvienam darbuotojui, kuris dar neturi paskyros, sukuriama paskyra (el. paštas = darbuotojo
/// el. paštas) ir priskiriami vaidmenys. Atskira nuo DbSeeder, kad paskyras būtų galima pridėti ir į jau užpildytą
/// duomenų bazę (nieko netrinant). Antras paleidimas nieko nedubliuoja: paskyrą turintys darbuotojai praleidžiami.
/// Neaktyvus darbuotojas paskyrą turi, bet prisijungti negali (R16).
/// </summary>
public sealed class AccountSeeder(AppDbContext db, UserManager<IdentityUser> users, ILogger<AccountSeeder> logger)
{
    public async Task SeedAsync(string? password, CancellationToken ct = default)
    {
        // Tik pirmą kartą (kol sistemoje nėra jokios paskyros). Kitaip kiekvieną paleidimą paskyra su vieša demonstracine slaptažodžiu
        // atsirastų ir naujai administratoriaus sukurtai kortelei, o tikras žmogus savo slaptažodžiu užsiregistruoti nebegalėtų.
        if (await users.Users.AnyAsync(ct))
        {
            return;
        }

        var pending = await db.Employees.Where(e => e.IdentityUserId == null).ToListAsync(ct);
        if (pending.Count == 0)
        {
            return;
        }

        await EnsurePasswordIsValidAsync(password);

        foreach (var employee in pending)
        {
            var user = new IdentityUser { UserName = employee.Email, Email = employee.Email, EmailConfirmed = true };
            var created = await users.CreateAsync(user, password!);
            if (!created.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Nepavyko sukurti paskyros {employee.Email}: {string.Join("; ", created.Errors.Select(e => e.Description))}");
            }

            var roles = await users.AddToRolesAsync(user, RolesFor(employee.Id));
            if (!roles.Succeeded)
            {
                throw new InvalidOperationException($"Nepavyko priskirti vaidmenų {employee.Email}.");
            }

            employee.IdentityUserId = user.Id; // darbuotojas ↔ paskyra susiejami (R20)
        }

        await db.SaveChangesAsync(ct);
        logger.LogInformation("Sukurtos testinės paskyros: {Count}.", pending.Count);
    }

    /// <summary>Slaptažodis tikrinamas tais pačiais Identity validatoriais kaip registruojantis – prieš sukuriant bet ką.</summary>
    private async Task EnsurePasswordIsValidAsync(string? password)
    {
        if (string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException("Nenurodytas Seed:DemoPassword (dotnet user-secrets arba aplinkos kintamasis).");
        }

        var probe = new IdentityUser { UserName = "seed@expenseflow.lt", Email = "seed@expenseflow.lt" };
        var errors = new List<string>();
        foreach (var validator in users.PasswordValidators)
        {
            var result = await validator.ValidateAsync(users, probe, password);
            errors.AddRange(result.Errors.Select(e => e.Description));
        }

        if (errors.Count > 0)
        {
            throw new InvalidOperationException($"Seed:DemoPassword netenkina slaptažodžio taisyklių: {string.Join(" ", errors)}");
        }
    }

    /// <summary>Vaidmenys pagal darbuotojo numerį testiniuose duomenyse.</summary>
    private static string[] RolesFor(int employeeId) => employeeId switch
    {
        1 or 2 or 3 or 4 => [AppRoles.Vadovas, AppRoles.Darbuotojas], // direktorius ir skyrių vadovai
        5 => [AppRoles.Buhalteris, AppRoles.Darbuotojas],            // vyriausioji buhalterė
        6 or 23 => [AppRoles.Administratorius],                       // du administratoriai: vienas kitą pavaduoja (R20)
        _ => [AppRoles.Darbuotojas],
    };
}
