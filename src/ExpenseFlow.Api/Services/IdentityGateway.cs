using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Services;

/// <summary>Interfaces of Application that need Identity; they are here, because Application knows nothing about Identity.</summary>
public sealed class IdentityGateway(UserManager<IdentityUser> users, AppDbContext db, TimeProvider time)
    : IAccountSessions, IUserDirectory, IInvitedAccounts
{
    /// <summary>Ends the sessions: a new SecurityStamp (cookies stop working within about 1 minute), refresh tokens are revoked.</summary>
    public async Task InvalidateAsync(string userId, CancellationToken ct = default)
    {
        var user = await users.FindByIdAsync(userId);
        if (user is not null)
        {
            await users.UpdateSecurityStampAsync(user);
        }

        var now = time.GetUtcNow().UtcDateTime;
        var tokens = await db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ToListAsync(ct);
        foreach (var token in tokens)
        {
            token.RevokedAt = now;
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>The employee was deleted: the account loses all roles and sessions.</summary>
    public async Task RevokeAccessAsync(string userId, CancellationToken ct = default)
    {
        var user = await users.FindByIdAsync(userId);
        if (user is not null)
        {
            var roles = await users.GetRolesAsync(user);
            if (roles.Count > 0)
            {
                await users.RemoveFromRolesAsync(user, roles);
            }
        }

        await InvalidateAsync(userId, ct);
    }

    public async Task<IReadOnlySet<string>> WhichExistAsync(IReadOnlyCollection<string> emails, CancellationToken ct = default)
    {
        var names = emails.Select(e => e.ToUpperInvariant()).ToList();
        return (await users.Users.Where(u => names.Contains(u.NormalizedEmail!)).Select(u => u.Email!).ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    public async Task<string> CreateAsync(string email, IReadOnlyCollection<string> roles, CancellationToken ct = default)
    {
        var user = new IdentityUser { UserName = email, Email = email };
        var result = await users.CreateAsync(user); // without a password: nobody can sign in yet
        if (result.Succeeded)
        {
            result = await users.AddToRolesAsync(user, roles);
        }

        return result.Succeeded
            ? user.Id
            : throw new BusinessRuleException(new("{0}: {1}", email, string.Join(" ", result.Errors.Select(e => e.Description).Distinct())));
    }

    /// <summary>Active people who cannot sign in yet: without an account, or invited and still without a password and a company account.</summary>
    public Task<int> CountNotJoinedAsync(CancellationToken ct = default) =>
        db.Employees.CountAsync(e => e.IsActive &&
            (e.IdentityUserId == null || db.Users.Any(u => u.Id == e.IdentityUserId && u.PasswordHash == null && !db.UserLogins.Any(l => l.UserId == u.Id))), ct);

    public Task<int> CountAccountsAsync(CancellationToken ct = default) => users.Users.CountAsync(ct);

    /// <summary>Waiting for the administrator: not linked with an employee, or without any role.</summary>
    public Task<int> CountPendingAccountsAsync(CancellationToken ct = default) =>
        users.Users.CountAsync(u =>
            !db.Employees.Any(e => e.IdentityUserId == u.Id) ||
            !db.UserRoles.Any(r => r.UserId == u.Id), ct);

    public async Task<IReadOnlyList<(string Id, string Email)>> ListPendingAccountsAsync(CancellationToken ct = default)
    {
        var rows = await users.Users
            .Where(u => !db.Employees.Any(e => e.IdentityUserId == u.Id) || !db.UserRoles.Any(r => r.UserId == u.Id))
            .OrderBy(u => u.Email)
            .Select(u => new { u.Id, Email = u.Email ?? u.UserName ?? u.Id })
            .ToListAsync(ct);
        return rows.Select(r => (r.Id, r.Email)).ToList();
    }

    public async Task<IReadOnlyDictionary<string, string>> GetEmailsAsync(IEnumerable<string> userIds, CancellationToken ct = default)
    {
        var ids = userIds.Distinct().ToList();
        return await users.Users
            .Where(u => ids.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.Email ?? u.UserName ?? u.Id, ct);
    }

    public async Task<bool> IsInRoleAsync(string userId, string role, CancellationToken ct = default)
    {
        var user = await users.FindByIdAsync(userId);
        return user is not null && await users.IsInRoleAsync(user, role);
    }

    public async Task<IReadOnlyList<string>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default) =>
        [.. (await users.GetUsersInRoleAsync(role)).Select(u => u.Id)];
}
