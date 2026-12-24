using ExpenseFlow.Api.Auth;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Services;

/// <summary>
/// Invitations: a link with which a person creates the password themselves. There is no mail server to set up,
/// so the administrator sends the links the way the company already talks.
/// </summary>
public sealed class InvitationService(
    UserManager<IdentityUser> users, IInvitedAccounts accounts, IAppDbContext db, ICurrentUser currentUser, IAuditLog audit)
{
    /// <summary>A new invitation cancels the earlier one of the same person.</summary>
    public async Task<IReadOnlyList<InvitationDto>> InviteAsync(IReadOnlyCollection<int> employeeIds, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var people = await db.Employees
            .Where(e => employeeIds.Contains(e.Id))
            .OrderBy(e => e.LastName).ThenBy(e => e.FirstName)
            .ToListAsync(ct);
        if (people.Count != employeeIds.Distinct().Count())
        {
            throw new NotFoundException("Employee not found.");
        }

        var invitations = new List<InvitationDto>();
        foreach (var person in people)
        {
            if (!person.IsActive)
            {
                throw new BusinessRuleException(new("{0} is not active.", person.FullName));
            }

            var account = person.IdentityUserId is { } id ? await users.FindByIdAsync(id) : null;
            if (account is null)
            {
                if ((await accounts.WhichExistAsync([person.Email], ct)).Count > 0)
                {
                    throw new ConflictException(new("{0} has already registered. Give the rights on the page of the person.", person.FullName));
                }

                person.IdentityUserId = await accounts.CreateAsync(person.Email, [AppRoles.Employee], ct);
                account = await users.FindByIdAsync(person.IdentityUserId);
            }

            if (account!.PasswordHash is not null || (await users.GetLoginsAsync(account)).Count > 0)
            {
                throw new ConflictException(new("{0} has already joined.", person.FullName));
            }

            await users.UpdateSecurityStampAsync(account); // the links made earlier stop working
            audit.Add(AuditActions.PersonInvited, "Employee", person.Id.ToString());
            invitations.Add(new InvitationDto(person.Id, person.FullName, person.Email, account.Id,
                await users.GenerateUserTokenAsync(account, InvitationTokenProvider.ProviderName, InvitationTokenProvider.Purpose)));
        }

        await db.SaveChangesAsync(ct);
        return invitations;
    }
}
