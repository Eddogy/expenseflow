using System.Text.RegularExpressions;
using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Tests.Unit;

// Regular expressions: the end must be strict (no extra new line).
public class RegexPatternsTests
{
    [Theory]
    [InlineData(RegexPatterns.Iban, "LT121000011101001000", true)]
    [InlineData(RegexPatterns.Iban, "LT121000011101001000\n", false)] // with "$" .NET would let this through
    [InlineData(RegexPatterns.Phone, "+37061234567\n", false)]
    [InlineData(RegexPatterns.PaymentReference, "PAV-2026-1\n", false)]
    [InlineData(RegexPatterns.Email, "ona@company.lt", true)]
    [InlineData(RegexPatterns.Email, "ona@company", false)] // the end is missing: the invitation would go nowhere
    [InlineData(RegexPatterns.Email, "ona@company.lt\n", false)]
    public void Pattern_IsStrictAtTheEnd(string pattern, string value, bool expected) =>
        Assert.Equal(expected, Regex.IsMatch(value, pattern));
}
