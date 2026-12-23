using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Services;

/// <summary>Paskyrų vaidmenys. Vaidmuo – tik paskyrai su aktyviu darbuotoju; administratorius negali atimti vaidmens
/// pats sau; visada lieka bent vienas aktyvus administratorius (R18, R20). Api sluoksnyje, nes dirba su Identity.</summary>
public sealed class AdminUserService(
    UserManager<IdentityUser> users,
    IAppDbContext db,
    ICurrentUser currentUser,
    IAuditLog audit,
    TimeProvider time)
{
    public async Task<IReadOnlyList<AdminUserDto>> ListAsync(CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        var accounts = await users.Users.AsNoTracking().OrderBy(u => u.Email).ToListAsync(ct);
        var linked = await db.Employees.AsNoTracking()
            .Where(e => e.IdentityUserId != null)
            .Select(e => new { IdentityUserId = e.IdentityUserId!, e.Id, Name = e.FirstName + " " + e.LastName })
            .ToDictionaryAsync(e => e.IdentityUserId, ct);

        // Po užklausą kiekvienam vaidmeniui, ne kiekvienai paskyrai (išvengiame N+1)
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
                    account.LockoutEnd > now);
            })
            .ToList();
    }

    public async Task SetRolesAsync(string userId, IReadOnlyList<string> roles, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        var requested = roles.Distinct().ToList();
        if (requested.Any(r => !AppRoles.All.Contains(r)))
        {
            throw new BusinessRuleException("Nežinomas vaidmuo.", "roles");
        }

        // Separation of duties: whoever hands out rights must not also pay out money
        if (requested.Contains(AppRoles.Buhalteris) && requested.Contains(AppRoles.Administratorius))
        {
            throw new BusinessRuleException("Tas pats žmogus negali būti ir buhalteris, ir administratorius.", "roles");
        }

        var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException("Paskyra nerasta.");
        var current = await users.GetRolesAsync(user);
        var employee = await db.Employees.AsNoTracking()
            .Where(e => e.IdentityUserId == user.Id)
            .Select(e => new { e.Id, e.IsActive })
            .FirstOrDefaultAsync(ct);

        // Vaidmuo be aktyvaus darbuotojo nieko neleistų, tik klaidintų (R20)
        var toAdd = requested.Except(current).ToList();
        if (toAdd.Count > 0 && employee is not { IsActive: true })
        {
            throw new BusinessRuleException(
                employee is null
                    ? "Pirmiausia susiekite paskyrą su darbuotoju – tik tada galima suteikti vaidmenį."
                    : "Darbuotojas deaktyvuotas – vaidmenų suteikti negalima.",
                "roles");
        }

        var removesAdmin = current.Contains(AppRoles.Administratorius) && !requested.Contains(AppRoles.Administratorius);
        if (removesAdmin && user.Id == currentUser.UserId)
        {
            throw new BusinessRuleException("Administratoriaus vaidmens sau atimti negalima.", "roles");
        }

        // Skaičiuojami tik administratoriai su aktyviu darbuotoju – deaktyvuotas neprisijungs
        if (removesAdmin && await CountActiveAdminsAsync(exceptUserId: user.Id, ct) == 0)
        {
            throw new BusinessRuleException("Sistemoje turi likti bent vienas aktyvus administratorius.", "roles");
        }

        // Atėmus „Vadovas“ iš kitų darbuotojų vadovo, jų išlaidų niekas nematytų (R12)
        var removesManager = current.Contains(AppRoles.Vadovas) && !requested.Contains(AppRoles.Vadovas);
        if (removesManager && employee is not null &&
            await db.Employees.AnyAsync(e => e.ManagerId == employee.Id && e.IsActive, ct))
        {
            throw new BusinessRuleException(
                "Šis darbuotojas yra kitų darbuotojų vadovas – pirmiausia jiems priskirkite kitą vadovą (meniu „Darbuotojai“).", "roles");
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

        // Pakeitus SecurityStamp, naujos teisės įsigalioja per ~1 min.
        await users.UpdateSecurityStampAsync(user);
        audit.Add(AuditActions.RolesChanged, "User", user.Id,
            $"{FormatRoles(current)} → {FormatRoles(requested)}");
        await db.SaveChangesAsync(ct);
    }

    public async Task LinkEmployeeAsync(string userId, int employeeId, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administratorius);
        var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException("Paskyra nerasta.");
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == employeeId, ct)
            ?? throw new BusinessRuleException("Darbuotojas nerastas.", "employeeId");

        if (employee.IdentityUserId is not null && employee.IdentityUserId != user.Id)
        {
            throw new ConflictException("Šis darbuotojas jau susietas su kita paskyra.");
        }

        if (await db.Employees.AnyAsync(e => e.IdentityUserId == user.Id && e.Id != employeeId, ct))
        {
            throw new ConflictException("Ši paskyra jau susieta su kitu darbuotoju.");
        }

        employee.IdentityUserId = user.Id;
        audit.Add(AuditActions.AccountLinked, "Employee", employee.Id.ToString(), "Paskyra susieta su darbuotoju");
        await db.SaveChangesAsync(ct);
        await users.UpdateSecurityStampAsync(user);
    }

    private async Task<int> CountActiveAdminsAsync(string exceptUserId, CancellationToken ct)
    {
        var adminIds = (await users.GetUsersInRoleAsync(AppRoles.Administratorius))
            .Select(u => u.Id)
            .Where(id => id != exceptUserId)
            .ToList();
        return await db.Employees.CountAsync(e => e.IsActive && e.IdentityUserId != null && adminIds.Contains(e.IdentityUserId), ct);
    }

    private static string FormatRoles(IEnumerable<string> roles)
    {
        var list = roles.OrderBy(r => r).ToList();
        return list.Count == 0 ? "be vaidmens" : string.Join(", ", list);
    }
}
