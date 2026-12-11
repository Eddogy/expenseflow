using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Tests.Unit;

// PVM skaičiavimas: apvalinama nuo nulio, ne „bankininko“ būdu.
public class VatCalculatorTests
{
    // Atributuose decimal negalimas, todėl skaičiai double ir verčiami testo viduje
    [Theory]
    [InlineData(12.10, 21, 2.10)]
    [InlineData(0.42, 12, 0.05)] // „bankininko“ apvalinimas duotų 0,04 – mums reikia 0,05
    [InlineData(10.00, 0, 0.00)]
    [InlineData(105.00, 5, 5.00)]
    public void FromGross_RoundsAwayFromZero(double gross, int rate, double expected) =>
        Assert.Equal((decimal)expected, VatCalculator.FromGross((decimal)gross, rate));

    [Theory]
    [InlineData(ExpenseCategory.Apgyvendinimas, 12)]
    [InlineData(ExpenseCategory.Degalai, 21)]
    [InlineData(ExpenseCategory.Reprezentacija, 21)]
    public void DefaultRate_DependsOnCategory(ExpenseCategory category, int expected) =>
        Assert.Equal(expected, VatCalculator.DefaultRate(category));

    [Fact]
    public void MaxVat_UsesTopRate() =>
        Assert.Equal(VatCalculator.FromGross(121.00m, VatCalculator.MaxRate), VatCalculator.MaxVat(121.00m));
}
