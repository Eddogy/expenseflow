using System.Globalization;

namespace ExpenseFlow.Application.Common;

/// <summary>Amounts as the reader's language writes them: 12,10 € or €12.10. Stored and counted without formatting.</summary>
public static class Formats
{
    // English as written in the euro area, the same choice as on the website
    private static readonly CultureInfo English = CultureInfo.GetCultureInfo("en-IE");
    private static readonly CultureInfo Lithuanian = CultureInfo.GetCultureInfo("lt-LT");

    private static bool IsLithuanian => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "lt";

    /// <summary>How the reader's language writes numbers.</summary>
    public static CultureInfo Culture => IsLithuanian ? Lithuanian : English;

    public static string Money(decimal value) =>
        IsLithuanian ? value.ToString("N2", Lithuanian) + "\u00A0€" : "€" + value.ToString("N2", English);

    public static string Percent(int value) => IsLithuanian ? $"{value} %" : $"{value}%";

    /// <summary>Whole euros, for limits: 150 € or €150.</summary>
    public static string RoundMoney(decimal value) =>
        IsLithuanian ? value.ToString("N0", Lithuanian) + "\u00A0€" : "€" + value.ToString("N0", English);
}
