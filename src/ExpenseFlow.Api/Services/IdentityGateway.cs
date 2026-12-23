using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Services;

/// <summary>Application sąsajos, kurioms reikia Identity; čia, nes Application apie Identity nežino.</summary>
public sealed class IdentityGateway(UserManager<IdentityUser> users, AppDbContext db, TimeProvider time)
    : IAccountSessions, IUserDirectory
{
    /// <summary>Nutraukia sesijas: naujas SecurityStamp (slapukai nebegalioja per ~1 min.), atnaujinimo žetonai atšaukiami.</summary>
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

    /// <summary>Darbuotojas ištrintas: paskyra netenka visų vaidmenų ir sesijų (R20).</summary>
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

    public Task<int> CountAccountsAsync(CancellationToken ct = default) => users.Users.CountAsync(ct);

    /// <summary>Laukia administratoriaus (R20, P17): nesusieta su darbuotoju arba neturi nė vieno vaidmens.</summary>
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
