using System.Globalization;
using System.Numerics;
using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// Checks an IBAN: its format and check digits. The check digits catch typing mistakes while an employee is being entered,
/// and not only when the bank refuses the transfer.
/// </summary>
public static class IbanValidator
{
    /// <summary>
    /// ISO 13616 ("mod 97"): the first 4 characters move to the end, letters become numbers (A=10 … Z=35),
    /// and the remainder of dividing by 97 must be 1. Spaces are ignored.
    /// </summary>
    public static bool IsValid(string? iban)
    {
        var text = (iban ?? string.Empty).Replace(" ", string.Empty, StringComparison.Ordinal).ToUpperInvariant();
        if (!Regex.IsMatch(text, RegexPatterns.Iban))
        {
            return false; // the system accepts only Lithuanian accounts
        }

        var rearranged = text[4..] + text[..4];
        var digits = string.Concat(rearranged.Select(c => char.IsLetter(c) ? (c - 'A' + 10).ToString(CultureInfo.InvariantCulture) : c.ToString()));
        // a number of about 24 digits does not fit into long
        return BigInteger.Parse(digits, CultureInfo.InvariantCulture) % 97 == 1;
    }
}
