using System.Security.Claims;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Api.Auth;

/// <summary>Why the company account did not let the person in. The names go into the address of the sign-in page.</summary>
public enum CompanySignInProblem
{
    /// <summary>The company has no such person in ExpenseFlow.</summary>
    Unknown,

    /// <summary>The service does not vouch for the email.</summary>
    Unconfirmed,

    /// <summary>The employee is deactivated or the account is locked.</summary>
    Inactive,

    /// <summary>The person changed their mind.</summary>
    Cancelled,

    /// <summary>The conversation with the service did not succeed.</summary>
    Failed,

    /// <summary>The service does not answer at all.</summary>
    Unavailable,
}

public sealed record CompanySignInResult(IdentityUser? User, CompanySignInProblem? Problem = null);

/// <summary>
/// Finds whose account it is here. The first time by the email, later by the number of the account, which never changes.
/// A person from the list of employees needs no invitation: the company account is the proof of who they are.
/// </summary>
public sealed class CompanySignIn(
    UserManager<IdentityUser> users,
    SignInGuard guard,
    IInvitedAccounts accounts,
    IAppDbContext db,
    IAuditLog audit,
    IOptions<CompanySignInOptions> options,
    ILogger<CompanySignIn> logger)
{
    public async Task<CompanySignInResult> FindAsync(ClaimsPrincipal person, CancellationToken ct)
    {
        var number = person.FindFirstValue("sub") ?? throw new InvalidOperationException("The service did not say whose account it is.");
        var known = await users.FindByLoginAsync(options.Value.Authority, number);
        if (known is null)
        {
            var (account, problem) = await RecogniseAsync(person, number, ct);
            if (account is null)
            {
                logger.LogWarning("Company account {Number} was refused: {Problem}", number, problem);
                return new CompanySignInResult(null, problem);
            }

            known = account;
        }

        return await guard.IsAllowedAsync(known)
            ? new CompanySignInResult(known)
            : new CompanySignInResult(null, CompanySignInProblem.Inactive);
    }

    /// <summary>The first time with this account.</summary>
    private async Task<CompanySignInResult> RecogniseAsync(ClaimsPrincipal person, string number, CancellationToken ct)
    {
        var email = person.FindFirstValue("email")?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(email) || !IsConfirmed(person))
        {
            return new(null, CompanySignInProblem.Unconfirmed);
        }

        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.BeginSerializableTransactionAsync(ct);
            var result = await JoinAsync(email, number, ct);
            if (result.User is not null)
            {
                await transaction.CommitAsync(ct);
            }

            return result;
        });
    }

    private async Task<CompanySignInResult> JoinAsync(string email, string number, CancellationToken ct)
    {
        var account = await users.FindByEmailAsync(email);
        var employee = account is null ? null : await db.Employees.FirstOrDefaultAsync(e => e.IdentityUserId == account.Id, ct);
        if (employee is null)
        {
            employee = await db.Employees.FirstOrDefaultAsync(e => e.Email == email && e.IdentityUserId == null, ct);
            if (employee is null)
            {
                return new(null, CompanySignInProblem.Unknown);
            }

            if (!employee.IsActive)
            {
                return new(null, CompanySignInProblem.Inactive);
            }

            account = await GiveAccountAsync(employee, account, ct);
        }
        else if (await HasOtherAsync(account!))
        {
            // The company has given the email of one person to another; the old account must not go together with it
            return new(null, CompanySignInProblem.Unknown);
        }

        ThrowIfFailed(await users.AddLoginAsync(account!, new UserLoginInfo(options.Value.Authority, number, options.Value.Name)));
        audit.Add(AuditActions.CompanyAccountLinked, nameof(Employee), employee.Id.ToString());
        await db.SaveChangesAsync(ct);
        return new(account);
    }

    private async Task<IdentityUser> GiveAccountAsync(Employee employee, IdentityUser? registered, CancellationToken ct)
    {
        if (registered is null)
        {
            employee.IdentityUserId = await accounts.CreateAsync(employee.Email, [AppRoles.Employee], ct);
            return (await users.FindByIdAsync(employee.IdentityUserId))!;
        }

        // Somebody has registered with this email, and nobody has checked who. The owner of the email is here now,
        // so the password chosen then stops working.
        ThrowIfFailed(await users.RemovePasswordAsync(registered));
        if ((await users.GetRolesAsync(registered)).Count == 0)
        {
            ThrowIfFailed(await users.AddToRoleAsync(registered, AppRoles.Employee));
        }

        employee.IdentityUserId = registered.Id;
        return registered;
    }

    private async Task<bool> HasOtherAsync(IdentityUser account) =>
        (await users.GetLoginsAsync(account)).Any(login => login.LoginProvider == options.Value.Authority);

    private bool IsConfirmed(ClaimsPrincipal person) => person.FindFirstValue("email_verified") switch
    {
        null => options.Value.TrustEmails,
        var answer => bool.TryParse(answer, out var isConfirmed) && isConfirmed,
    };

    private static void ThrowIfFailed(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(string.Join(" ", result.Errors.Select(e => e.Description)));
        }
    }
}
