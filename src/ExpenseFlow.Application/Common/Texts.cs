using System.Globalization;
using System.Resources;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// Texts that people read, in the language of the current request. The English sentence itself is the key,
/// so the code stays readable and English needs no file; Lithuanian is in Texts.lt.resx.
/// </summary>
public sealed class Texts
{
    private static readonly ResourceManager Translations = new(typeof(Texts));

    private Texts()
    {
        // Not static only because ASP.NET Core needs the type to find the same file for form field messages
    }

    public static string Get(string english) => Translations.GetString(english, CultureInfo.CurrentUICulture) ?? english;

    /// <summary>Amounts, dates and statuses are passed as they are: each language writes them in its own way.</summary>
    public static string Get(string english, params object[] args) =>
        string.Format(CultureInfo.InvariantCulture, Get(english), Array.ConvertAll(args, a => (object)Show(a)));

    private static string Show(object value) => value switch
    {
        decimal amount => Formats.Money(amount),
        DateOnly date => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        ExpenseStatus status => Labels.Of(status),
        IEnumerable<string> list => string.Join(", ", list),
        IEnumerable<LocalizedText> list => string.Join(", ", list),
        _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty,
    };
}
