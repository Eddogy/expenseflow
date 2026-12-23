using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Tests.Unit;

// VAT calculation: rounded away from zero and not the "banker's" way.
public class VatCalculatorTests
{
    // Attributes cannot have decimal, so the numbers are double and are converted inside the test
    [Theory]
    [InlineData(12.10, 21, 2.10)]
    [InlineData(0.42, 12, 0.05)] // "banker's" rounding would give 0.04, and we need 0.05
    [InlineData(10.00, 0, 0.00)]
    [InlineData(105.00, 5, 5.00)]
    public void FromGross_RoundsAwayFromZero(double gross, int rate, double expected) =>
        Assert.Equal((decimal)expected, VatCalculator.FromGross((decimal)gross, rate));

    [Theory]
    [InlineData(ExpenseCategory.Accommodation, 12)]
    [InlineData(ExpenseCategory.Fuel, 21)]
    [InlineData(ExpenseCategory.ClientEntertainment, 21)]
    public void DefaultRate_DependsOnCategory(ExpenseCategory category, int expected) =>
        Assert.Equal(expected, VatCalculator.DefaultRate(category));

    [Fact]
    public void MaxVat_UsesTopRate() =>
        Assert.Equal(VatCalculator.FromGross(121.00m, VatCalculator.MaxRate), VatCalculator.MaxVat(121.00m));
}
