namespace ExpenseFlow.Api.Auth;

/// <summary>
/// JWT settings of the mobile app. Key comes only from user-secrets or environment variables, never from appsettings.json:
/// with it anyone could sign a token for any user.
/// </summary>
public sealed class JwtOptions
{
    public const string Section = "Jwt";

    public string Issuer { get; set; } = "ExpenseFlow";
    public string Audience { get; set; } = "ExpenseFlow.Mobile";
    public string Key { get; set; } = string.Empty;

    /// <summary>Short, so that a stolen token soon stops working.</summary>
    public int AccessTokenMinutes { get; set; } = 15;

    /// <summary>Long, so that the app does not ask for the password often.</summary>
    public int RefreshTokenDays { get; set; } = 14;

    /// <summary>Grace period: for this many seconds after a rotation the old token still returns the same successor
    /// (a lost answer, parallel requests) instead of revoking every session.</summary>
    public int RefreshReuseGraceSeconds { get; set; } = 60;
}
