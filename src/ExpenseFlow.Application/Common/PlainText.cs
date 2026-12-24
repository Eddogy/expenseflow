using System.Globalization;
using System.Text;

namespace ExpenseFlow.Application.Common;

/// <summary>Text for comparing: without accents and capitals, so "sviezia" and "Šviežia" are the same word.</summary>
public static class PlainText
{
    public static string Of(string text) => string.Concat(text.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
        .Select(char.ToLowerInvariant));
}
