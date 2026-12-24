using System.Globalization;

namespace ExpenseFlow.TestBank;

/// <summary>A sentence in both languages, kept together: the bank has too few of them for files of translations.</summary>
public sealed record BankText(string English, string Lithuanian)
{
    public string In(string language) => language == Lt ? Lithuanian : English;

    public const string Lt = "lt";

    /// <summary>Only "lt" or "en", whatever the address or the header says.</summary>
    public static string Language(string? wanted) =>
        wanted?.StartsWith(Lt, StringComparison.OrdinalIgnoreCase) == true ? Lt : "en";

    /// <summary>€1,234.50 in English, 1 234,50 € in Lithuanian.</summary>
    public static string Euro(decimal amount, string language) => language == Lt
        ? amount.ToString("N2", CultureInfo.GetCultureInfo("lt-LT")) + " €"
        : "€" + amount.ToString("N2", CultureInfo.InvariantCulture);
}
