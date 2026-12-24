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

    // Who gets the VAT back. The rules come from the VAT law, so each line is one of its cases
    [Theory]
    [InlineData(DocumentType.VatInvoice, ExpenseCategory.Equipment, 121, false, "LT1", 21, 0, VatLoss.None)]
    [InlineData(DocumentType.VatInvoice, ExpenseCategory.ClientEntertainment, 121, false, "LT1", 10.5, 0, VatLoss.ClientEntertainment)]
    [InlineData(DocumentType.CashReceipt, ExpenseCategory.Equipment, 121, false, "LT1", 0, 21, VatLoss.NoInvoice)]
    [InlineData(DocumentType.CashReceipt, ExpenseCategory.ClientEntertainment, 121, false, "LT1", 0, 10.5, VatLoss.NoInvoice)] // an invoice would have brought back only half
    [InlineData(DocumentType.Invoice, ExpenseCategory.Equipment, 121, false, "LT1", 0, 21, VatLoss.NoInvoice)]
    [InlineData(DocumentType.CashReceipt, ExpenseCategory.Fuel, 121, true, "LT1", 21, 0, VatLoss.None)] // a fuel receipt with the buyer counts as an invoice
    [InlineData(DocumentType.CashReceipt, ExpenseCategory.Fuel, 121, false, "LT1", 0, 21, VatLoss.BuyerNotNamed)]
    [InlineData(DocumentType.CashReceipt, ExpenseCategory.Fuel, 150.01, true, "LT1", 0, 21, VatLoss.NoInvoice)] // over the limit nothing helps but an invoice
    [InlineData(DocumentType.VatInvoice, ExpenseCategory.Transport, 121, false, "EE1", 0, 0, VatLoss.AnotherCountry)]
    [InlineData(DocumentType.CashReceipt, ExpenseCategory.Meals, 121, false, "", 0, 0, VatLoss.AnotherCountry)]
    public void ReturnOf_FollowsTheLaw(
        DocumentType document, ExpenseCategory category, double amount, bool buyerNamed, string vatCode, double back, double lost, VatLoss reason) =>
        Assert.Equal(new VatReturn((decimal)back, (decimal)lost, reason),
            VatCalculator.ReturnOf(21m, (decimal)amount, document, category, buyerNamed, vatCode));

    [Fact]
    public void ReturnOf_NoVat_LosesNothing() =>
        Assert.Equal(new VatReturn(0m, 0m, VatLoss.None),
            VatCalculator.ReturnOf(0m, 60m, DocumentType.CashReceipt, ExpenseCategory.Transport, false, "LT1"));
}
