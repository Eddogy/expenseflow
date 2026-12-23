using ExpenseFlow.Api.Auth;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Identity;

namespace ExpenseFlow.Api.Services;

/// <summary>
/// Changing a password: by the person who knows the old one, or with a one-time link an administrator hands over.
/// The administrator never sees the new password, so nobody else can act in the employee's name.
/// Either way every other session ends.
/// </summary>
public sealed class PasswordService(
    UserManager<IdentityUser> users,
    SignInManager<IdentityUser> signIn,
    IAccountSessions sessions,
    ICurrentUser currentUser,
    IAuditLog audit,
    IAppDbContext db)
{
    // One text for a wrong account, a used link and an old link: a stranger learns nothing from the difference
    private const string InvalidLink = "The link has expired or was already used. Ask your administrator for a new one.";

    /// <summary>Returns the account so the caller can keep the current browser signed in.</summary>
    public async Task<IdentityUser> ChangeAsync(ChangePasswordRequest request, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(currentUser.UserId ?? string.Empty)
            ?? throw new AuthenticationFailedException("Your session has ended. Sign in again.");

        // Wrong guesses count towards the lockout: a stolen session must not become a way to guess the password
        var check = await signIn.CheckPasswordSignInAsync(user, request.CurrentPassword, lockoutOnFailure: true);
        if (!check.Succeeded)
        {
            throw new BusinessRuleException(
                check.IsLockedOut ? "Too many attempts. Try again in 15 minutes." : "The current password is wrong.",
                "currentPassword");
        }

        ThrowIfFailed(await users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword));
        await FinishAsync(user, AuditActions.PasswordChanged, "Changed by the account owner", ct);
        return user;
    }

    /// <summary>A new link cancels the earlier one. Valid for 24 hours and for one use.</summary>
    public async Task<PasswordResetLink> CreateResetLinkAsync(string userId, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        if (userId == currentUser.UserId)
        {
            throw new BusinessRuleException("Change your own password in the user menu.");
        }

        var user = await users.FindByIdAsync(userId) ?? throw new NotFoundException("Account not found.");
        await sessions.InvalidateAsync(user.Id, ct); // also changes the stamp, which kills older links
        audit.Add(AuditActions.PasswordResetStarted, "User", user.Id);
        await db.SaveChangesAsync(ct);
        return new PasswordResetLink(user.Id, await users.GeneratePasswordResetTokenAsync(user));
    }

    public async Task ResetAsync(ResetPasswordRequest request, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(request.UserId) ?? throw new BusinessRuleException(InvalidLink);
        // The first password: the person came with an invitation
        var isInvitation = user.PasswordHash is null &&
            await users.VerifyUserTokenAsync(user, InvitationTokenProvider.ProviderName, InvitationTokenProvider.Purpose, request.Token);
        var result = isInvitation
            ? await users.AddPasswordAsync(user, request.NewPassword)
            : await users.ResetPasswordAsync(user, request.Token, request.NewPassword);
        if (result.Errors.Any(e => e.Code == nameof(IdentityErrorDescriber.InvalidToken)))
        {
            throw new BusinessRuleException(InvalidLink);
        }

        ThrowIfFailed(result);
        await users.SetLockoutEndDateAsync(user, null); // a forgotten password usually means a locked account too
        await users.ResetAccessFailedCountAsync(user);
        await FinishAsync(user, AuditActions.PasswordChanged, "Changed with a one-time link", ct);
    }

    private async Task FinishAsync(IdentityUser user, string action, string details, CancellationToken ct)
    {
        await sessions.InvalidateAsync(user.Id, ct);
        audit.Add(action, "User", user.Id, details);
        await db.SaveChangesAsync(ct);
    }

    private static void ThrowIfFailed(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            throw new BusinessRuleException(string.Join(" ", result.Errors.Select(e => e.Description).Distinct()), "newPassword");
        }
    }
}
