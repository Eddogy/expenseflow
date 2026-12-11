using ExpenseFlow.Application.Common;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure;

/// <summary>
/// Paleidžiant programą pritaiko laukiančias migracijas, kad duomenų bazė visada atitiktų kodą, o jei įjungta –
/// įkelia testinius duomenis. Naudojame migracijas (ne EnsureCreated): jos išlaiko pakeitimų istoriją ir leidžia keisti
/// jau veikiančią duomenų bazę.
/// </summary>
public static class DatabaseInitializer
{
    public static async Task InitializeDatabaseAsync(
        this IServiceProvider services, bool seedTestData, string? demoPassword = null, CancellationToken ct = default)
    {
        // Scope: AppDbContext gyvena tik vienai „užklausai“; paleidimo metu užklausos nėra, todėl sukuriame savo
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync(ct);

        // Vaidmenys kuriami visada, ne tik su testiniais duomenimis: be jų pirmam administratoriui nebūtų ką priskirti
        await EnsureRolesAsync(scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>());

        if (seedTestData)
        {
            await scope.ServiceProvider.GetRequiredService<DbSeeder>().SeedAsync(ct);

            // Paskyros kiekvienam darbuotojui (ir jau užpildytoje duomenų bazėje). Be slaptažodžio – tik įspėjame,
            // kad API vis tiek pasileistų; prisijungti tada negalima, kol neįvestas Seed:DemoPassword.
            if (string.IsNullOrWhiteSpace(demoPassword))
            {
                scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseInitializer")
                    .LogWarning("Seed:DemoPassword nenustatytas – testinės paskyros nesukurtos (dotnet user-secrets set).");
            }
            else
            {
                await scope.ServiceProvider.GetRequiredService<AccountSeeder>().SeedAsync(demoPassword, ct);
            }
        }
    }

    /// <summary>Sukuria trūkstamus keturis vaidmenis (AppRoles.All). Kartoti saugu: esamų nekeičia.</summary>
    public static async Task EnsureRolesAsync(RoleManager<IdentityRole> roleManager)
    {
        foreach (var role in AppRoles.All)
        {
            if (await roleManager.RoleExistsAsync(role))
            {
                continue;
            }

            var result = await roleManager.CreateAsync(new IdentityRole(role));
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Nepavyko sukurti vaidmens {role}: {string.Join("; ", result.Errors.Select(e => e.Description))}");
            }
        }
    }
}
