namespace ExpenseFlow.Application.Common;

/// <summary>The only place where VAT is calculated, so that the amounts match everywhere.</summary>
public static class VatCalculator
{
    /// <summary>VAT rates allowed in Lithuania (in percent): the standard one, the reduced ones and 0%.</summary>
    public static readonly int[] AllowedRates = [21, 12, 5, 0];

    /// <summary>The highest VAT rate in Lithuania; it limits a VAT amount corrected by hand.</summary>
    public const int MaxRate = 21;

    /// <summary>
    /// VAT from an amount with VAT: amount × rate / (100 + rate), e.g. €12.10 and 21% → €2.10.
    /// AwayFromZero is the usual rounding (0.045 → 0.05) that accounting expects.
    /// </summary>
    public static decimal FromGross(decimal gross, int ratePercent) =>
        Math.Round(gross * ratePercent / (100m + ratePercent), 2, MidpointRounding.AwayFromZero);

    /// <summary>The largest VAT amount a person may type in: as if the whole amount had 21% VAT.</summary>
    public static decimal MaxVat(decimal gross) => FromGross(gross, MaxRate);

    /// <summary>The default rate in the form: 12% for accommodation, 21% for other categories. A person can correct it.</summary>
    public static int DefaultRate(ExpenseCategory category) =>
        category == ExpenseCategory.Accommodation ? 12 : MaxRate;

    /// <summary>
    /// How much VAT the company gets back. It needs a VAT invoice (VAT law, article 64). One exception: a fuel receipt up to
    /// €150 with the buyer printed on it counts as an invoice (article 80, part 7). Client entertainment gives back half.
    /// </summary>
    public static VatReturn ReturnOf(
        decimal vatAmount, decimal amount, DocumentType documentType, ExpenseCategory category, bool buyerNamed, string vendorVatCode)
    {
        if (vatAmount <= 0m)
        {
            return new VatReturn(0m, 0m, VatLoss.None);
        }

        if (!vendorVatCode.StartsWith("LT", StringComparison.Ordinal))
        {
            return new VatReturn(0m, 0m, VatLoss.AnotherCountry);
        }

        var half = category == ExpenseCategory.ClientEntertainment;
        var most = half ? Math.Round(vatAmount / 2m, 2, MidpointRounding.AwayFromZero) : vatAmount;
        var fuelReceipt = CashReceiptRules.CanReplaceInvoice(documentType, category, amount);
        if (documentType == DocumentType.VatInvoice || (fuelReceipt && buyerNamed))
        {
            return new VatReturn(most, 0m, half ? VatLoss.ClientEntertainment : VatLoss.None);
        }

        return new VatReturn(0m, most, fuelReceipt ? VatLoss.BuyerNotNamed : VatLoss.NoInvoice);
    }
}
