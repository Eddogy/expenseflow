using System.Globalization;
using System.Numerics;
using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// IBAN tikrinimas: formatas ir kontrolinis skaičius. Kontrolinis skaičius pagauna perrašymo klaidas jau įvedant
/// darbuotoją, o ne tik tada, kai bankas atmeta pavedimą.
/// </summary>
public static class IbanValidator
{
    /// <summary>
    /// ISO 13616 („mod 97“): pirmieji 4 ženklai perkeliami į galą, raidės keičiamos skaičiais (A=10 … Z=35),
    /// liekana dalijant iš 97 turi būti 1. Tarpai ignoruojami.
    /// </summary>
    public static bool IsValid(string? iban)
    {
        var text = (iban ?? string.Empty).Replace(" ", string.Empty, StringComparison.Ordinal).ToUpperInvariant();
        if (!Regex.IsMatch(text, RegexPatterns.Iban))
        {
            return false; // sistemoje – tik Lietuvos sąskaitos
        }

        var rearranged = text[4..] + text[..4];
        var digits = string.Concat(rearranged.Select(c => char.IsLetter(c) ? (c - 'A' + 10).ToString(CultureInfo.InvariantCulture) : c.ToString()));
        // ~24 skaitmenų skaičius netelpa į long
        return BigInteger.Parse(digits, CultureInfo.InvariantCulture) % 97 == 1;
    }
}
