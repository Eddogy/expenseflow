namespace ExpenseFlow.Api.Auth;

/// <summary>
/// The company's own accounts (Microsoft Entra ID, Google Workspace or any other service that speaks OpenID Connect).
/// Without an address there is no such button, and people sign in with a password.
/// </summary>
public sealed class CompanySignInOptions
{
    public const string Section = "CompanySignIn";

    /// <summary>The address of the service, for example https://login.microsoftonline.com/{tenant}/v2.0.</summary>
    public string Authority { get; set; } = string.Empty;

    public string ClientId { get; set; } = string.Empty;

    /// <summary>Only from secrets or environment variables, never from a file in git.</summary>
    public string ClientSecret { get; set; } = string.Empty;

    /// <summary>What the button says after "Sign in with", for example "Microsoft". Empty: "the company account".</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Believe an email the service has not marked as confirmed. Microsoft never marks it, so this is needed there.
    /// Safe only where the company itself gives out the accounts.
    /// </summary>
    public bool TrustEmails { get; set; }

    /// <summary>The address of the website, when it differs from the one this server sees (development behind Vite).</summary>
    public string SiteUrl { get; set; } = string.Empty;

    /// <summary>How this server reaches the service, when a browser uses another address (inside Docker).</summary>
    public string InternalUrl { get; set; } = string.Empty;

    public bool IsSet => Authority.Length > 0;
}
