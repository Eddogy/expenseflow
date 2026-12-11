using System.Security.Claims;
using ExpenseFlow.Api.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http;

namespace ExpenseFlow.Tests.Unit;

// Foninės užklausos (X-Background-Refresh: 1) sesijos nepratęsia, naudotojo veiksmai – pratęsia (NF17).
public class BackgroundRefreshTests
{
    private static readonly AuthenticationScheme Scheme = new("Identity.Application", null, typeof(CookieAuthenticationHandler));

    private static AuthenticationTicket Ticket() =>
        new(new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, "gabija")], "test")), Scheme.Name);

    private static HttpContext Request(bool background)
    {
        var http = new DefaultHttpContext();
        if (background)
        {
            http.Request.Headers[BackgroundRefresh.HeaderName] = "1";
        }

        return http;
    }

    [Theory]
    [InlineData(true, false)]  // foninis – nepratęsiama
    [InlineData(false, true)]  // naudotojo veiksmas – pratęsiama
    public async Task SlidingExpiration_IsSkippedOnlyForBackgroundRequests(bool background, bool expectedRenew)
    {
        var options = new CookieAuthenticationOptions();
        BackgroundRefresh.Apply(options);
        var context = new CookieSlidingExpirationContext(Request(background), Scheme, options, Ticket(), TimeSpan.FromMinutes(20), TimeSpan.FromMinutes(10))
        {
            ShouldRenew = true, // praėjo daugiau nei pusė laiko – įprastai slapukas būtų pratęstas
        };

        await options.Events.CheckSlidingExpiration(context);

        Assert.Equal(expectedRenew, context.ShouldRenew);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task IdentityCheck_StillRuns_ButDoesNotRenewForBackground(bool background, bool expectedRenew)
    {
        var options = new CookieAuthenticationOptions();
        var identityCheckRan = false;
        // Taip elgiasi Identity patikra (SecurityStampValidator): patikrina paskyrą ir paprašo perrašyti slapuką
        options.Events.OnValidatePrincipal = context =>
        {
            identityCheckRan = true;
            context.ShouldRenew = true;
            return Task.CompletedTask;
        };
        BackgroundRefresh.Apply(options);
        var context = new CookieValidatePrincipalContext(Request(background), Scheme, options, Ticket());

        await options.Events.ValidatePrincipal(context);

        Assert.True(identityCheckRan); // saugumo patikra (vaidmenys, nutraukta sesija) neišjungta
        Assert.Equal(expectedRenew, context.ShouldRenew);
    }
}
