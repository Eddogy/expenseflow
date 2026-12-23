using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Tests.Unit;

/// <summary>An IBAN carries two check digits, so most typing mistakes are found before any money leaves.</summary>
public class IbanValidatorTests
{
    [Theory]
    [InlineData("LT121000011101001000", true)]    // an example of a Lithuanian IBAN
    [InlineData("LT12 1000 0111 0100 1000", true)] // the same with spaces
    [InlineData("LT121000011101001001", false)]   // the last digit is changed, so the check digits do not match
    [InlineData("LT211000011101001000", false)]   // the check digits are swapped
    [InlineData("DE89370400440532013000", false)] // valid but not Lithuanian (the system accepts only LT)
    [InlineData("", false)]
    public void IsValid_ChecksTheFormatAndTheCheckDigits(string iban, bool expected) =>
        Assert.Equal(expected, IbanValidator.IsValid(iban));
}
