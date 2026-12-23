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
    /// <summary>Reclaimable VAT for the report: only from a VAT invoice, and 50% of it for client entertainment.</summary>
    public static decimal Deductible(decimal vatAmount, DocumentType documentType, ExpenseCategory category)
    {
        if (documentType != DocumentType.VatInvoice)
        {
            return 0m;
        }

        return category == ExpenseCategory.ClientEntertainment
            ? Math.Round(vatAmount / 2m, 2, MidpointRounding.AwayFromZero)
            : vatAmount;
    }
}
