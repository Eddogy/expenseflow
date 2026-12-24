using ExpenseFlow.Application.Common;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure;

/// <summary>
/// At start applies the waiting migrations, so that the database always matches the code, and loads the sample data
/// if that is switched on. Migrations and not EnsureCreated: they keep the history of changes and can change
/// a database that is already in use.
/// </summary>
public static class DatabaseInitializer
{
    public static async Task InitializeDatabaseAsync(
        this IServiceProvider services, bool seedTestData, string? demoPassword = null, CancellationToken ct = default)
    {
        // There is no request at start, so AppDbContext needs its own scope
        await using var scope = services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<AppDbContext>().Database;
        if (database.IsRelational())
        {
            await database.MigrateAsync(ct); // a database in memory has no tables to change
        }

        // The roles are always created, not only with sample data: otherwise there would be nothing to give the first administrator
        await EnsureRolesAsync(scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>());

        if (seedTestData)
        {
            await scope.ServiceProvider.GetRequiredService<DbSeeder>().SeedAsync(ct);

            // Accounts for every employee (in a filled database too). Without a password there is only a warning,
            // so that the API still starts; nobody can sign in until Seed:DemoPassword is set.
            if (string.IsNullOrWhiteSpace(demoPassword))
            {
                scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseInitializer")
                    .LogWarning("Seed:DemoPassword is not set, so the demo accounts were not created (dotnet user-secrets set).");
            }
            else
            {
                await scope.ServiceProvider.GetRequiredService<AccountSeeder>().SeedAsync(demoPassword, ct);
            }
        }
    }

    /// <summary>Creates the missing ones of the four roles (AppRoles.All). Safe to repeat: existing ones are not changed.</summary>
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
                    $"Could not create the role {role}: {string.Join("; ", result.Errors.Select(e => e.Description))}");
            }
        }
    }
}
