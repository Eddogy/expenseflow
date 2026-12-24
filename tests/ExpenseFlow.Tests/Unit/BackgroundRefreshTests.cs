using System.Security.Claims;
using ExpenseFlow.Api.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http;

namespace ExpenseFlow.Tests.Unit;

// Background requests (X-Background-Refresh: 1) do not extend the session, actions of the user do.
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
    [InlineData(true, false)]  // background: not extended
    [InlineData(false, true)]  // an action of the user: extended
    public async Task SlidingExpiration_IsSkippedOnlyForBackgroundRequests(bool background, bool expectedRenew)
    {
        var options = new CookieAuthenticationOptions();
        BackgroundRefresh.Apply(options);
        var context = new CookieSlidingExpirationContext(Request(background), Scheme, options, Ticket(), TimeSpan.FromMinutes(20), TimeSpan.FromMinutes(10))
        {
            ShouldRenew = true, // more than half of the time has passed: normally the cookie would be renewed
        };

        await options.Events.CheckSlidingExpiration(context);

        Assert.Equal(expectedRenew, context.ShouldRenew);
    }

    [Fact]
    public void LiveUpdates_AreBackgroundToo() // the page connects by itself again and again, and nobody may be sitting at it
    {
        var http = new DefaultHttpContext();
        http.Request.Path = "/api/v1/changes";

        Assert.True(BackgroundRefresh.IsBackground(http.Request));
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task IdentityCheck_StillRuns_ButDoesNotRenewForBackground(bool background, bool expectedRenew)
    {
        var options = new CookieAuthenticationOptions();
        var identityCheckRan = false;
        // This is what the check of Identity (SecurityStampValidator) does: it checks the account and asks to write the cookie again
        options.Events.OnValidatePrincipal = context =>
        {
            identityCheckRan = true;
            context.ShouldRenew = true;
            return Task.CompletedTask;
        };
        BackgroundRefresh.Apply(options);
        var context = new CookieValidatePrincipalContext(Request(background), Scheme, options, Ticket());

        await options.Events.ValidatePrincipal(context);

        Assert.True(identityCheckRan); // the security check (roles, ended session) is not switched off
        Assert.Equal(expectedRenew, context.ShouldRenew);
    }
}
