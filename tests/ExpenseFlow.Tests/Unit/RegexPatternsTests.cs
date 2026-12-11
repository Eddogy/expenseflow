using System.Text.RegularExpressions;
using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Tests.Unit;

// Reguliariosios išraiškos: pabaiga turi būti griežta (be papildomos naujos eilutės).
public class RegexPatternsTests
{
    [Theory]
    [InlineData(RegexPatterns.Iban, "LT121000011101001000", true)]
    [InlineData(RegexPatterns.Iban, "LT121000011101001000\n", false)] // su „$“ .NET tai praleistų
    [InlineData(RegexPatterns.Phone, "+37061234567\n", false)]
    [InlineData(RegexPatterns.PaymentReference, "PAV-2026-1\n", false)]
    public void Pattern_IsStrictAtTheEnd(string pattern, string value, bool expected) =>
        Assert.Equal(expected, Regex.IsMatch(value, pattern));
}
