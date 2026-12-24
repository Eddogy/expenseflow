using System.Globalization;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// Search in a person's own expenses, by the same rules as on the website: every word has to be found, in any order;
/// "#63" is an exact number and "12.40" an exact amount.
/// </summary>
public static class ExpenseSearch
{
    public static List<ExpenseListItem> Find(IEnumerable<ExpenseListItem> expenses, string text)
    {
        var words = PlainText.Of(text).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return [.. expenses.Where(e => Matches(e, words))];
    }

    private static bool Matches(ExpenseListItem e, string[] words)
    {
        var all = PlainText.Of(string.Join(' ', $"#{e.Id}", e.VendorName, e.Description, e.ProjectCode, e.ProjectName, e.ReceiptNumber, Labels.Of(e.Category)));
        return words.All(word =>
            word.StartsWith('#') && int.TryParse(word[1..], NumberStyles.None, CultureInfo.InvariantCulture, out var id) ? e.Id == id
            : AmountIn(word) is { } amount ? e.Amount == amount
            : all.Contains(word, StringComparison.Ordinal));
    }

    /// <summary>"12,40" and "12.4" are amounts; "12" may be anything, so it is searched for as text.</summary>
    private static decimal? AmountIn(string word)
    {
        var number = word.Replace(',', '.');
        return number.Contains('.', StringComparison.Ordinal) && decimal.TryParse(number, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount) ? amount : null;
    }
}
