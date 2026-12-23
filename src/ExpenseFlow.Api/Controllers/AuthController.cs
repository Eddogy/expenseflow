using System.Text.RegularExpressions;
using ExpenseFlow.Api.Auth;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Prisijungimas: svetainei – slapukas (HttpOnly, JavaScript jo nemato), programėlei – JWT žetonai (token, refresh, revoke).</summary>
[Route("api/v1/auth")]
public sealed class AuthController(
    SignInManager<IdentityUser> signIn,
    SignInGuard guard,
    TokenService tokens,
    PasswordService passwords,
    ICurrentUser currentUser,
    IAntiforgery antiforgery,
    UserManager<IdentityUser> users,
    IOptions<RegistrationOptions> registration,
    ILogger<AuthController> logger) : ApiControllerBase
{
    /// <summary>Prisijungimas: teisingas el. paštas ir slaptažodis → serveris nustato slapuką (galioja 30 min. be veiklos).</summary>
    [HttpPost("login")]
    [SkipAntiforgery] // prisijungiant sesijos dar nėra, todėl žetono dar neturime
    [EnableRateLimiting("login")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var user = await guard.CheckPasswordAsync(request.Email, request.Password);
        // isPersistent: false – slapukas dingsta uždarius naršyklę
        await signIn.SignInAsync(user, isPersistent: false);
        return NoContent();
    }

    /// <summary>Atsijungimas: slapukas pašalinamas.</summary>
    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout()
    {
        await signIn.SignOutAsync();
        return NoContent();
    }

    /// <summary>Kas dabar prisijungęs ir kokie jo vaidmenys. Neprisijungus – 401. Kartu išduoda CSRF žetoną (slapukas XSRF-TOKEN):
    /// jis susietas su prisijungusiu naudotoju, todėl svetainė šį adresą kviečia atidarius ir iškart po prisijungimo.</summary>
    [HttpGet("me")]
    [Authorize]
    public async Task<MeDto> Me(CancellationToken ct)
    {
        var tokenSet = antiforgery.GetAndStoreTokens(HttpContext);
        if (tokenSet.RequestToken is { } requestToken)
        {
            // HttpOnly = false: svetainė turi jį perskaityti ir įdėti į antraštę; prisijungimo slapukas lieka HttpOnly
            Response.Cookies.Append("XSRF-TOKEN", requestToken, new CookieOptions
            {
                HttpOnly = false,
                Secure = Request.IsHttps,
                SameSite = SameSiteMode.Strict,
                Path = "/",
            });
        }

        // Vaidmenys galioja tik susietam aktyviam darbuotojui, kitaip – tuščias sąrašas
        var employee = await currentUser.GetEmployeeAsync(ct);
        IReadOnlyList<string> roles = employee is { IsActive: true } ? currentUser.Roles : [];
        return new MeDto(
            currentUser.UserId ?? string.Empty,
            currentUser.Email ?? string.Empty,
            roles,
            employee?.Id,
            employee?.FullName,
            IsPending: roles.Count == 0 || employee is null);
    }

    /// <summary>
    /// Registracija tik darbo el. paštu (R20). Paskyra sukuriama be vaidmens, kol administratorius jos nesusies su
    /// darbuotoju (P20). Atsakymas vienodas (204) ir naujai, ir jau esamai paskyrai: kitaip pagal atsakymą būtų galima
    /// sužinoti, kurie el. paštai užregistruoti (paskyrų atspėjimas, A07).
    /// </summary>
    [HttpPost("register")]
    [SkipAntiforgery] // registruojantis sesijos dar nėra
    [EnableRateLimiting("login")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Register(RegisterRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var domain = registration.Value.AllowedEmailDomain;
        // Regex.Escape, kad taškas domene nereikštų „bet koks simbolis“
        if (!Regex.IsMatch(email, $@"^[^@\s]+@{Regex.Escape(domain)}$"))
        {
            throw new BusinessRuleException($"Registruotis galima tik darbo el. paštu (@{domain}).", "email");
        }

        var user = new IdentityUser { UserName = email, Email = email };
        var result = await users.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            // Silpnas slaptažodis atmetamas vienodai visiems, todėl apie jį galima pasakyti
            var passwordErrors = result.Errors.Where(e => e.Code.StartsWith("Password", StringComparison.Ordinal)).ToList();
            if (passwordErrors.Count > 0)
            {
                return RegistrationProblem("password", passwordErrors);
            }

            // Netinkami simboliai el. pašte (pvz., ą, č) irgi nepriklauso nuo to, ar paskyra yra
            var emailErrors = result.Errors
                .Where(e => e.Code is nameof(IdentityErrorDescriber.InvalidUserName) or nameof(IdentityErrorDescriber.InvalidEmail))
                .ToList();
            if (emailErrors.Count > 0)
            {
                return RegistrationProblem("email", emailErrors);
            }

            // El. paštas jau užregistruotas: atsakome kaip sėkmės atveju, žinutė – tik žurnale (A07)
            logger.LogWarning("Registracija su jau užregistruotu el. paštu.");
        }

        return NoContent();
    }

    /// <summary>Programėlei: prisijungimas gaunant prieigos JWT (15 min.) ir atnaujinimo žetoną (14 d.). Slapuko nenustato.</summary>
    [HttpPost("token")]
    [AllowAnonymous]
    [SkipAntiforgery] // programėlė naudoja JWT, ne slapuką – CSRF negresia
    [EnableRateLimiting("login")]
    public async Task<TokenResponse> Token(LoginRequest request, CancellationToken ct)
    {
        var user = await guard.CheckPasswordAsync(request.Email, request.Password);
        return await tokens.IssueAsync(user, ct);
    }

    /// <summary>Programėlei: nauja žetonų pora (rotacija). Senasis atnaujinimo žetonas atšaukiamas; jo pakartotinis
    /// panaudojimas (vagystės požymis) atšaukia visas naudotojo sesijas. Netinkamas žetonas – 401.</summary>
    [HttpPost("refresh")]
    [AllowAnonymous]
    [SkipAntiforgery]
    [EnableRateLimiting("refresh")]
    public async Task<TokenResponse> Refresh(RefreshRequest request, CancellationToken ct) =>
        await tokens.RefreshAsync(request.RefreshToken, ct)
        ?? throw new AuthenticationFailedException("Sesija baigėsi – prisijunkite iš naujo.");

    /// <summary>Programėlei: atsijungiant atnaujinimo žetonas atšaukiamas. Nežinomas žetonas klaidos negrąžina.</summary>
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

    /// <summary>400 su Identity klaidomis prie vieno formos lauko (React jas rodo prie lauko).</summary>
    private ActionResult RegistrationProblem(string field, IEnumerable<IdentityError> errors) =>
        ValidationProblem(new ValidationProblemDetails(new Dictionary<string, string[]>
        {
            [field] = errors.Select(e => e.Description).Distinct().ToArray(),
        })
        { Title = "Registracija nepavyko." });
}
