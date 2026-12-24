using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using OpenIddict.Server;
using static OpenIddict.Abstractions.OpenIddictConstants;
using static OpenIddict.Server.OpenIddictServerEvents;

namespace ExpenseFlow.TestIdentity;

/// <summary>Who may ask for a sign-in and where the answer may go. The library checks the rest of the standard by itself.</summary>
public sealed class Rules(IOptions<IdentityOptions> options)
    : IOpenIddictServerHandler<ValidateAuthorizationRequestContext>, IOpenIddictServerHandler<ValidateTokenRequestContext>
{
    /// <summary>The browser has brought a person here. A mistake is shown on the page: an unknown address gets no answer at all.</summary>
    public ValueTask HandleAsync(ValidateAuthorizationRequestContext context)
    {
        if (context.ClientId != options.Value.ClientId)
        {
            context.Reject(Errors.InvalidClient, "This program is not known here.");
        }
        else if (context.RedirectUri is null || !options.Value.ReturnUrls.Contains(context.RedirectUri))
        {
            context.Reject(Errors.InvalidRequest, "People are not sent back to this address.");
        }

        return ValueTask.CompletedTask;
    }

    /// <summary>The program changes the code into the answer, from server to server.</summary>
    public ValueTask HandleAsync(ValidateTokenRequestContext context)
    {
        var isKnown = context.ClientId == options.Value.ClientId && AreEqual(context.ClientSecret ?? string.Empty, options.Value.ClientSecret);
        if (!isKnown)
        {
            context.Reject(Errors.InvalidClient, "The program or its secret is wrong.");
        }

        return ValueTask.CompletedTask;
    }

    /// <summary>Takes the same time for every wrong secret, so it cannot be guessed letter by letter.</summary>
    private static bool AreEqual(string one, string other) =>
        CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(one), Encoding.UTF8.GetBytes(other));
}
