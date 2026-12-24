using System.Security.Claims;
using Microsoft.AspNetCore;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc;
using OpenIddict.Abstractions;
using OpenIddict.Server.AspNetCore;
using static OpenIddict.Abstractions.OpenIddictConstants;

namespace ExpenseFlow.TestIdentity.Pages;

/// <summary>"Who are you?" Nobody asks for a password here: it is a test service, and everybody in it is made up.</summary>
public sealed class ChooseModel : IdentityPage
{
    /// <summary>What ExpenseFlow asked with. The form carries it along, because the answer has to be tied to that question.</summary>
    public IEnumerable<KeyValuePair<string, string>> Question { get; private set; } = [];

    public void OnGet() => Question = Asked().GetParameters()
        .Select(p => KeyValuePair.Create(p.Key, (string?)p.Value ?? string.Empty));

    public IActionResult OnPost(string? account)
    {
        const string Scheme = OpenIddictServerAspNetCoreDefaults.AuthenticationScheme;

        if (Accounts.Find(account) is not { } chosen)
        {
            return Forbid(new AuthenticationProperties(new Dictionary<string, string?>
            {
                [OpenIddictServerAspNetCoreConstants.Properties.Error] = Errors.AccessDenied,
                [OpenIddictServerAspNetCoreConstants.Properties.ErrorDescription] = "The person has changed their mind.",
            }), Scheme);
        }

        var identity = new ClaimsIdentity(Scheme, Claims.Name, Claims.Role);
        identity.SetClaim(Claims.Subject, chosen.Id)
            .SetClaim(Claims.Name, chosen.Name)
            .SetClaim(Claims.Email, chosen.Email)
            .SetClaim(Claims.EmailVerified, chosen.IsEmailConfirmed)
            .SetScopes(Asked().GetScopes())
            .SetDestinations(_ => [Destinations.IdentityToken]);
        return SignIn(new ClaimsPrincipal(identity), Scheme);
    }

    private OpenIddictRequest Asked() =>
        HttpContext.GetOpenIddictServerRequest() ?? throw new InvalidOperationException("This page opens only with a question of a program.");
}
