namespace ExpenseFlow.TestIdentity;

/// <summary>A sentence in both languages, kept together: there are too few of them for files of translations.</summary>
public sealed record PageText(string English, string Lithuanian)
{
    public const string Lt = "lt";

    public string In(string language) => language == Lt ? Lithuanian : English;

    /// <summary>Only "lt" or "en", whatever the request says.</summary>
    public static string Language(string? wanted) =>
        wanted?.StartsWith(Lt, StringComparison.OrdinalIgnoreCase) == true ? Lt : "en";
}
