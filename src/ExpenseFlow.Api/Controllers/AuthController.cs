using System.Text.RegularExpressions;
using ExpenseFlow.Api.Auth;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Signing in: a cookie for the website (HttpOnly, hidden from JavaScript), JWT tokens for the app (token, refresh, revoke).</summary>
[Route("api/v1/auth")]
public sealed class AuthController(
    SignInManager<IdentityUser> signIn,
    SignInGuard guard,
    TokenService tokens,
    PasswordService passwords,
    ICurrentUser currentUser,
    IAntiforgery antiforgery,
    UserManager<IdentityUser> users,
    ICompanyService companies,
    ILogger<AuthController> logger) : ApiControllerBase
{
    /// <summary>Sign in: with the right email and password the server sets a cookie (valid for 30 minutes without activity).</summary>
    [HttpPost("login")]
    [SkipAntiforgery] // there is no session while signing in, so there is no token yet
    [EnableRateLimiting("login")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var user = await guard.CheckPasswordAsync(request.Email, request.Password);
        // isPersistent: false: the cookie disappears when the browser is closed
        await signIn.SignInAsync(user, isPersistent: false);
        return NoContent();
    }

    /// <summary>Sign out: the cookie is removed.</summary>
    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout()
    {
        await signIn.SignOutAsync();
        return NoContent();
    }

    /// <summary>Who is signed in and with what roles; 401 if nobody. Also issues the CSRF token (cookie XSRF-TOKEN), which belongs
    /// to the signed-in user, so the website calls this address when it opens and right after signing in.</summary>
    [HttpGet("me")]
    [Authorize]
    public async Task<MeDto> Me(CancellationToken ct)
    {
        var tokenSet = antiforgery.GetAndStoreTokens(HttpContext);
        if (tokenSet.RequestToken is { } requestToken)
        {
            // HttpOnly = false: the website has to read it and put it into the header; the sign-in cookie stays HttpOnly
            Response.Cookies.Append("XSRF-TOKEN", requestToken, new CookieOptions
            {
                HttpOnly = false,
                Secure = Request.IsHttps,
                SameSite = SameSiteMode.Strict,
                Path = "/",
            });
        }

        // Roles work only for a linked active employee, otherwise the list is empty
        var employee = await currentUser.GetEmployeeAsync(ct);
        IReadOnlyList<string> roles = employee is { IsActive: true } ? currentUser.Roles : [];
        return new MeDto(
            currentUser.UserId ?? string.Empty,
            currentUser.Email ?? string.Empty,
            roles,
            employee?.Id,
            employee?.FullName,
            IsPending: roles.Count == 0 || employee is null,
            HasPassword: await users.FindByIdAsync(currentUser.UserId ?? string.Empty) is { PasswordHash: not null });
    }

    /// <summary>
    /// Registration, only with a work email. The account has no role until the administrator links it with an
    /// employee. The answer is the same (204) for a new and an existing account: otherwise it would reveal
    /// which emails are registered.
    /// </summary>
    [HttpPost("register")]
    [SkipAntiforgery] // there is no session while registering
    [EnableRateLimiting("login")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken ct)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var domain = (await companies.CurrentAsync(ct)).EmailDomain;
        if (domain.Length == 0)
        {
            throw new ForbiddenException("Only invited people can join. Ask your administrator for a link.");
        }

        // Regex.Escape, so that the dot of the domain does not mean "any character"
        if (!Regex.IsMatch(email, $@"^[^@\s]+@{Regex.Escape(domain)}$"))
        {
            throw new BusinessRuleException(new("Only a work email (@{0}) can be used.", domain), "email");
        }

        var user = new IdentityUser { UserName = email, Email = email };
        var result = await users.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            // A weak password is refused in the same way for everyone, so it is safe to say so
            var passwordErrors = result.Errors.Where(e => e.Code.StartsWith("Password", StringComparison.Ordinal)).ToList();
            if (passwordErrors.Count > 0)
            {
                return RegistrationProblem("password", passwordErrors);
            }

            // Characters not allowed in an email (e.g. ą, č) do not depend on the account either
            var emailErrors = result.Errors
                .Where(e => e.Code is nameof(IdentityErrorDescriber.InvalidUserName) or nameof(IdentityErrorDescriber.InvalidEmail))
                .ToList();
            if (emailErrors.Count > 0)
            {
                return RegistrationProblem("email", emailErrors);
            }

            // The email is already registered: answer as if it had succeeded, and write it only to the log
            logger.LogWarning("Registration with an email that already has an account.");
        }

        return NoContent();
    }

    /// <summary>For the app: signs in and returns an access JWT (15 minutes) and a refresh token (14 days). Sets no cookie.</summary>
    [HttpPost("token")]
    [AllowAnonymous]
    [SkipAntiforgery] // the app uses a JWT and not a cookie, so CSRF is not possible
    [EnableRateLimiting("login")]
    public async Task<TokenResponse> Token(LoginRequest request, CancellationToken ct)
    {
        var user = await guard.CheckPasswordAsync(request.Email, request.Password);
        return await tokens.IssueAsync(user, ct);
    }

    /// <summary>For the app: a new pair of tokens (rotation). The old refresh token is revoked, and using it again
    /// (a sign of theft) revokes all sessions of the user. An invalid token gets a 401.</summary>
    [HttpPost("refresh")]
    [AllowAnonymous]
    [SkipAntiforgery]
    [EnableRateLimiting("refresh")]
    public async Task<TokenResponse> Refresh(RefreshRequest request, CancellationToken ct) =>
        await tokens.RefreshAsync(request.RefreshToken, ct)
        ?? throw new AuthenticationFailedException("Your session has ended. Sign in again.");

    /// <summary>For the app: signing out revokes the refresh token. An unknown token is not an error.</summary>
    [HttpPost("revoke")]
    [AllowAnonymous]
    [SkipAntiforgery]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Revoke(RefreshRequest request, CancellationToken ct)
    {
        await tokens.RevokeAsync(request.RefreshToken, ct);
        return NoContent();
    }

    /// <summary>Changes your own password. Other devices are signed out, this browser stays signed in.</summary>
    [HttpPost("change-password")]
    [Authorize]
    [EnableRateLimiting("login")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        var user = await passwords.ChangeAsync(request, ct);
        if (User.Identity?.AuthenticationType == IdentityConstants.ApplicationScheme)
        {
            await signIn.SignInAsync(user, isPersistent: false); // the old cookie carries the old security stamp
        }

        return NoContent();
    }

    /// <summary>Sets a new password with the one-time link received from an administrator.</summary>
    [HttpPost("reset-password")]
    [SkipAntiforgery] // the person is not signed in; the token in the link is the proof
    [EnableRateLimiting("login")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request, CancellationToken ct)
    {
        await passwords.ResetAsync(request, ct);
        return NoContent();
    }

    /// <summary>A 400 with Identity errors on one form field (React shows them next to the field).</summary>
    private ActionResult RegistrationProblem(string field, IEnumerable<IdentityError> errors) =>
        ValidationProblem(new ValidationProblemDetails(new Dictionary<string, string[]>
        {
            [field] = errors.Select(e => e.Description).Distinct().ToArray(),
        })
        { Title = Texts.Get("The account could not be created.") });
}
