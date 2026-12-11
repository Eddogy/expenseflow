namespace ExpenseFlow.Api.Auth;

/// <summary>
/// Programėlės JWT nustatymai. Key – tik iš user-secrets ar aplinkos kintamųjų, ne iš appsettings.json:
/// su juo galima pasirašyti žetoną bet kuriam naudotojui.
/// </summary>
public sealed class JwtOptions
{
    public const string Section = "Jwt";

    public string Issuer { get; set; } = "ExpenseFlow";
    public string Audience { get; set; } = "ExpenseFlow.Mobile";
    public string Key { get; set; } = string.Empty;

    /// <summary>Trumpas, kad pavogtas žetonas greitai nustotų galioti.</summary>
    public int AccessTokenMinutes { get; set; } = 15;

    /// <summary>Ilgas, kad programėlėje nereikėtų dažnai vesti slaptažodžio.</summary>
    public int RefreshTokenDays { get; set; } = 14;

    /// <summary>Malonės laikas: tiek sekundžių po rotacijos senas žetonas dar grąžina tą patį įpėdinį
    /// (prarastas atsakymas, lygiagrečios užklausos), užuot atšaukęs visas sesijas.</summary>
    public int RefreshReuseGraceSeconds { get; set; } = 60;
}
