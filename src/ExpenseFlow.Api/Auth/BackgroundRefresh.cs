using ExpenseFlow.Api.Controllers;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace ExpenseFlow.Api.Auth;

/// <summary>
/// Background requests (header X-Background-Refresh: 1) do not extend the session. Otherwise the bell of the website
/// would extend the 30-minute session every minute, and a page left open would never sign out.
/// </summary>
public static class BackgroundRefresh
{
    public const string HeaderName = "X-Background-Refresh";

    public static bool IsBackground(HttpRequest request) =>
        string.Equals(request.Headers[HeaderName], "1", StringComparison.Ordinal)
        || request.Path.Equals(ChangesController.Path, StringComparison.OrdinalIgnoreCase); // a browser cannot add a header there, and the page connects by itself

    /// <summary>Call after the Identity settings, because it wraps Identity's OnValidatePrincipal.</summary>
    public static void Apply(CookieAuthenticationOptions options)
    {
        options.Events.OnCheckSlidingExpiration = context =>
        {
            if (IsBackground(context.Request))
            {
                context.ShouldRenew = false;
            }

            return Task.CompletedTask;
        };

        // Identity checks the account every minute and writes the cookie again, which would extend the session too.
        // The check stays, but for a background request the cookie is not renewed.
        var identityCheck = options.Events.OnValidatePrincipal;
        options.Events.OnValidatePrincipal = async context =>
        {
            await identityCheck(context);
            if (IsBackground(context.Request))
            {
                context.ShouldRenew = false;
            }
        };
    }
}
