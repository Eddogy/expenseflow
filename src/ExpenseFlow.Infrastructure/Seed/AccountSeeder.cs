using ExpenseFlow.Application.Common;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Demo accounts: every employee without an account gets one (the same email) with roles.
/// It is separate from DbSeeder, so that accounts can be added to a database that already has data
/// (nothing is deleted). A second start duplicates nothing: employees with an account are skipped.
/// An inactive employee has an account but cannot sign in.
/// </summary>
public sealed class AccountSeeder(AppDbContext db, UserManager<IdentityUser> users, ILogger<AccountSeeder> logger)
{
    public async Task SeedAsync(string? password, CancellationToken ct = default)
    {
        // Only while there are no accounts at all, otherwise new employees would get an account with the demo password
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
                    $"Could not create the account {employee.Email}: {string.Join("; ", created.Errors.Select(e => e.Description))}");
            }

            var roles = await users.AddToRolesAsync(user, RolesFor(employee.Id));
            if (!roles.Succeeded)
            {
                throw new InvalidOperationException($"Could not give roles to {employee.Email}.");
            }

            employee.IdentityUserId = user.Id; // the employee and the account are linked
        }

        await SampleHistory.AddAsync(db, ct);
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Demo accounts created: {Count}.", pending.Count);
    }

    /// <summary>The password is checked by the same Identity validators as at registration, before anything is created.</summary>
    private async Task EnsurePasswordIsValidAsync(string? password)
    {
        if (string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException("Seed:DemoPassword is missing (dotnet user-secrets or an environment variable).");
        }

        var probe = new IdentityUser { UserName = "seed@logitera.lt", Email = "seed@logitera.lt" };
        var errors = new List<string>();
        foreach (var validator in users.PasswordValidators)
        {
            var result = await validator.ValidateAsync(users, probe, password);
            errors.AddRange(result.Errors.Select(e => e.Description));
        }

        if (errors.Count > 0)
        {
            throw new InvalidOperationException($"Seed:DemoPassword does not meet the password rules: {string.Join(" ", errors)}");
        }
    }

    /// <summary>Roles by the number of the employee in the sample data.</summary>
    private static string[] RolesFor(int employeeId) => employeeId switch
    {
        1 or 2 or 3 or 4 => [AppRoles.Manager, AppRoles.Employee], // the director and the heads of departments
        5 => [AppRoles.Accountant, AppRoles.Employee],            // the chief accountant
        6 or 23 => [AppRoles.Administrator],                       // two administrators: they stand in for each other
        _ => [AppRoles.Employee],
    };
}
