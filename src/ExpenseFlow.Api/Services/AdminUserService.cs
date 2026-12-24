using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Services;

/// <summary>Roles of accounts. Only an account with an active employee can have a role; administrators cannot take the role
/// away from themselves; at least one active administrator always remains. It is in the Api layer, because it works with Identity.</summary>
public sealed class AdminUserService(
    UserManager<IdentityUser> users,
    IAppDbContext db,
    ICurrentUser currentUser,
    IAuditLog audit,
    TimeProvider time)
{
    public async Task<IReadOnlyList<AdminUserDto>> ListAsync(CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var accounts = await users.Users.AsNoTracking().OrderBy(u => u.Email).ToListAsync(ct);
        var linked = await db.Employees.AsNoTracking()
            .Where(e => e.IdentityUserId != null)
            .Select(e => new { IdentityUserId = e.IdentityUserId!, e.Id, Name = e.FirstName + " " + e.LastName })
            .ToDictionaryAsync(e => e.IdentityUserId, ct);

        // One query per role and not per account (avoids N+1)
        var rolesByUser = new Dictionary<string, List<string>>();
        foreach (var role in AppRoles.All)
        {
            foreach (var member in await users.GetUsersInRoleAsync(role))
            {
                if (!rolesByUser.TryGetValue(member.Id, out var memberRoles))
                {
                    rolesByUser[member.Id] = memberRoles = [];
                }

                memberRoles.Add(role);
            }
        }

        var now = time.GetUtcNow();
        return accounts
            .Select(account =>
            {
                var employee = linked.GetValueOrDefault(account.Id);
                return new AdminUserDto(
                    account.Id,
                    account.Email ?? account.UserName ?? account.Id,
                    rolesByUser.GetValueOrDefault(account.Id, []).Order().ToList(),
                    employee?.Id,
                    employee?.Name,
                    account.PasswordHash is not null,
                    account.LockoutEnd > now);
            })
            .ToList();
    }

    public async Task SetRolesAsync(string userId, IReadOnlyList<string> roles, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var requested = roles.Distinct().ToList();
        if (requested.Any(r => !AppRoles.All.Contains(r)))
        {
            throw new BusinessRuleException("Unknown role.", "roles");
        }

        // Separation of duties: whoever hands out rights must not also pay out money
        if (requested.Contains(AppRoles.Accountant) && requested.Contains(AppRoles.Administrator))
        {
            throw new BusinessRuleException("One person cannot be both an accountant and an administrator.", "roles");
        }

        var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException("Account not found.");
        var current = await users.GetRolesAsync(user);
        var employee = await db.Employees.AsNoTracking()
            .Where(e => e.IdentityUserId == user.Id)
            .Select(e => new { e.Id, e.IsActive })
            .FirstOrDefaultAsync(ct);

        // A role without an active employee would allow nothing and only confuse
        var toAdd = requested.Except(current).ToList();
        if (toAdd.Count > 0 && employee is not { IsActive: true })
        {
            throw new BusinessRuleException(
                employee is null
                    ? "First link the account to an employee, then give it a role."
                    : "The employee is deactivated and cannot be given roles.",
                "roles");
        }

        var removesAdmin = current.Contains(AppRoles.Administrator) && !requested.Contains(AppRoles.Administrator);
        if (removesAdmin && user.Id == currentUser.UserId)
        {
            throw new BusinessRuleException("You cannot take the administrator role away from yourself.", "roles");
        }

        // Only administrators with an active employee count, because an inactive one cannot sign in
        if (removesAdmin && await CountActiveAdminsAsync(exceptUserId: user.Id, ct) == 0)
        {
            throw new BusinessRuleException("At least one active administrator must remain.", "roles");
        }

        // If the manager of other employees lost the "Manager" role, nobody would see their expenses
        var removesManager = current.Contains(AppRoles.Manager) && !requested.Contains(AppRoles.Manager);
        if (removesManager && employee is not null &&
            await db.Employees.AnyAsync(e => e.ManagerId == employee.Id && e.IsActive, ct))
        {
            throw new BusinessRuleException(
                "This employee manages other people. First give them another manager on the \"People\" page.", "roles");
        }

        var toRemove = current.Except(requested).ToList();
        if (toRemove.Count > 0)
        {
            await users.RemoveFromRolesAsync(user, toRemove);
        }

        if (toAdd.Count > 0)
        {
            await users.AddToRolesAsync(user, toAdd);
        }

        // After SecurityStamp changes, the new rights work within about 1 minute.
        await users.UpdateSecurityStampAsync(user);
        audit.Add(AuditActions.RolesChanged, "User", user.Id,
            new("{0} → {1}", ForAudit(current), ForAudit(requested)));
        await db.SaveChangesAsync(ct);
    }

    public async Task LinkEmployeeAsync(string userId, int employeeId, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException("Account not found.");
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == employeeId, ct)
            ?? throw new BusinessRuleException("Employee not found.", "employeeId");

        if (employee.IdentityUserId is not null && employee.IdentityUserId != user.Id)
        {
            throw new ConflictException("This employee is already linked to another account.");
        }

        if (await db.Employees.AnyAsync(e => e.IdentityUserId == user.Id && e.Id != employeeId, ct))
        {
            throw new ConflictException("This account is already linked to another employee.");
        }

        employee.IdentityUserId = user.Id;
        audit.Add(AuditActions.AccountLinked, "Employee", employee.Id.ToString());
        await db.SaveChangesAsync(ct);
        await users.UpdateSecurityStampAsync(user);
    }

    private async Task<int> CountActiveAdminsAsync(string exceptUserId, CancellationToken ct)
    {
        var adminIds = (await users.GetUsersInRoleAsync(AppRoles.Administrator))
            .Select(u => u.Id)
            .Where(id => id != exceptUserId)
            .ToList();
        return await db.Employees.CountAsync(e => e.IsActive && e.IdentityUserId != null && adminIds.Contains(e.IdentityUserId), ct);
    }

    private static List<string> ForAudit(IEnumerable<string> roles)
    {
        var list = roles.OrderBy(r => r).ToList();
        return list.Count == 0 ? ["No role"] : list;
    }
}
