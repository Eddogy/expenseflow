using System.Text.RegularExpressions;

namespace ExpenseFlow.TestBank.Payments;

/// <summary>The bank checks accounts itself and does not trust the client. Any SEPA country, not only Lithuania.</summary>
public static partial class Iban
{
    [GeneratedRegex("^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$")]
    private static partial Regex Shape();

    /// <summary>ISO 13616: the first four characters go to the end, letters become numbers, the remainder of ÷97 must be 1.</summary>
    public static bool IsValid(string iban)
    {
        if (!Shape().IsMatch(iban))
        {
            return false;
        }

        var remainder = 0;
        foreach (var c in iban[4..] + iban[..4])
        {
            var value = char.IsAsciiDigit(c) ? c - '0' : c - 'A' + 10;
            remainder = ((remainder * (value > 9 ? 100 : 10)) + value) % 97;
        }

        return remainder == 1;
    }

    /// <summary>LT12 1000 0111 0100 1000</summary>
    public static string Grouped(string iban) => string.Join(' ', iban.Chunk(4).Select(part => new string(part)));
}
