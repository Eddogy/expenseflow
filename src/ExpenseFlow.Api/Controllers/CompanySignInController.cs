using System.ComponentModel.DataAnnotations;
using System.Net;
using ExpenseFlow.Api.Auth;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Signing in with the company account (Microsoft, Google): the browser goes to that service and comes back. The app does the same in the browser of the phone.</summary>
[Route("api/v1/auth/company")]
[AllowAnonymous]
[EnableRateLimiting("login")]
public sealed class CompanySignInController(
    CompanySignIn companySignIn,
    AppSignInCodes codes,
    TokenService tokens,
    SignInManager<IdentityUser> signIn,
    UserManager<IdentityUser> users,
    SignInGuard guard,
    IOptions<CompanySignInOptions> options,
    ILogger<CompanySignInController> logger) : ApiControllerBase
{
    // What we want to remember until the person comes back. It travels encrypted, so nobody can change it on the way
    internal const string Language = "language";
    internal const string Prompt = "prompt";
    private const string From = "from";
    private const string AppChallenge = "challenge";
    private const string AppState = "state";

    /// <summary>Secrets of the app are random bytes in Base64Url: nothing else is let into the link back.</summary>
    private const string RandomText = "^[A-Za-z0-9_-]{16,128}$";

    /// <summary>The website: sends the browser to the service of the company. 404 if the company has none.</summary>
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status302Found)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> Start(string? from, string? lang) => AskAsync(new()
    {
        [Language] = lang,
        [From] = Url.IsLocalUrl(from) ? from : "/", // only our own pages, or a link could lead a person to a stranger's website
    });

    /// <summary>The app opens this address in the browser of the phone. The answer comes back to the app as expenseflow://sign-in.</summary>
    [HttpGet("phone")]
    [ProducesResponseType(StatusCodes.Status302Found)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> StartFromPhone(
        [Required, RegularExpression(RandomText)] string challenge, [Required, RegularExpression(RandomText)] string state, string? lang) => AskAsync(new()
        {
            [Language] = lang,
            [Prompt] = "select_account", // the person sees who is signing in, even if the browser remembers an account
            [AppChallenge] = challenge,
            [AppState] = state,
        });

    /// <summary>The app changes the code from the link into its tokens. The code works once, for a minute, and only with the secret of this app.</summary>
    [HttpPost("token")]
    [SkipAntiforgery] // the app uses a JWT and not a cookie, so CSRF is not possible
    public async Task<TokenResponse> Token(CompanyTokenRequest request, CancellationToken ct)
    {
        var user = codes.Redeem(request.Code, request.Secret) is { } id ? await users.FindByIdAsync(id) : null;
        return user is not null && await guard.IsAllowedAsync(user)
            ? await tokens.IssueAsync(user, ct)
            : throw new AuthenticationFailedException("Signing in took too long. Try again.");
    }

    /// <summary>The service has confirmed the person. Who is it here?</summary>
    [HttpGet("done")]
    [ApiExplorerSettings(IgnoreApi = true)] // only a browser gets here
    public async Task<IActionResult> Done(CancellationToken ct)
    {
        var answer = await HttpContext.AuthenticateAsync(IdentityConstants.ExternalScheme);
        await HttpContext.SignOutAsync(IdentityConstants.ExternalScheme);
        if (!answer.Succeeded)
        {
            return LocalRedirect(WayBack(null, CompanySignInProblem.Failed));
        }

        var (user, problem) = await companySignIn.FindAsync(answer.Principal, ct);
        if (user is null)
        {
            return LocalRedirect(WayBack(answer.Properties, problem ?? CompanySignInProblem.Failed));
        }

        if (answer.Properties.GetString(AppChallenge) is { } challenge)
        {
            return BackToApp(new() { ["code"] = codes.Issue(user.Id, challenge), [AppState] = answer.Properties.GetString(AppState) });
        }

        await signIn.SignInAsync(user, isPersistent: false);
        return LocalRedirect(answer.Properties.GetString(From) ?? "/");
    }

    /// <summary>The same page for the phone when it did not work out.</summary>
    [HttpGet("back")]
    [ApiExplorerSettings(IgnoreApi = true)]
    public IActionResult Back(CompanySignInProblem problem, [Required, RegularExpression(RandomText)] string state) =>
        BackToApp(new() { ["problem"] = NameOf(problem), [AppState] = state });

    /// <summary>Where the person goes when the company account did not work: to the sign-in page, or back to the app.</summary>
    internal static string WayBack(AuthenticationProperties? asked, CompanySignInProblem problem) =>
        asked?.GetString(AppState) is { } state
            ? QueryHelpers.AddQueryString("/api/v1/auth/company/back", new Dictionary<string, string?> { ["problem"] = NameOf(problem), [AppState] = state })
            : $"/login?problem={NameOf(problem)}";

    private async Task<IActionResult> AskAsync(Dictionary<string, string?> remembered)
    {
        if (!options.Value.IsSet)
        {
            return NotFound();
        }

        var properties = new AuthenticationProperties { RedirectUri = "/api/v1/auth/company/done" };
        foreach (var (name, value) in remembered)
        {
            properties.SetString(name, value);
        }

        try
        {
            await HttpContext.ChallengeAsync(CompanySignInSetup.Scheme, properties);
            return new EmptyResult(); // the redirect is already written
        }
        catch (InvalidOperationException ex) when (!Response.HasStarted)
        {
            // The addresses of the service are read from the service itself, and it does not answer
            logger.LogError(ex, "The company accounts do not answer.");
            return LocalRedirect(WayBack(properties, CompanySignInProblem.Unavailable));
        }
    }

    /// <summary>The browser opens the app by itself. If it asks for a press of a finger first, there is a link to press.</summary>
    private ContentResult BackToApp(Dictionary<string, string?> answer)
    {
        var link = QueryHelpers.AddQueryString("expenseflow://sign-in", answer);
        Response.Headers["Refresh"] = $"0; url={link}";
        Response.Headers.CacheControl = "no-store";
        return Content(ServerPage.Html(
            title: Texts.Get("Back to the app"),
            heading: Texts.Get("Back to the app"),
            body: $"""
                <p>{ServerPage.Text("ExpenseFlow opens by itself. If it does not, open it here:")}</p>
                <p class="links"><a class="button" href="{WebUtility.HtmlEncode(link)}">{ServerPage.Text("Open ExpenseFlow")}</a></p>
                """,
            slip: $"""
                {ServerPage.Line("Asked by", Texts.Get("Mobile app"))}
                {ServerPage.Line("Answer", Texts.Get(answer.ContainsKey("code") ? "Confirmed" : "Not confirmed"))}
                """), "text/html; charset=utf-8");
    }

    private static string NameOf(CompanySignInProblem problem) => problem.ToString().ToLowerInvariant();
}
