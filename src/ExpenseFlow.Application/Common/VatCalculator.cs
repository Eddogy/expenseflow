namespace ExpenseFlow.Application.Common;

/// <summary>Vienintelė vieta, kur skaičiuojamas PVM, kad sumos visur sutaptų.</summary>
public static class VatCalculator
{
    /// <summary>Leidžiami PVM tarifai Lietuvoje (procentais): standartinis, lengvatiniai ir 0 %.</summary>
    public static readonly int[] AllowedRates = [21, 12, 5, 0];

    /// <summary>Didžiausias PVM tarifas Lietuvoje – juo ribojama ranka pataisyta PVM suma.</summary>
    public const int MaxRate = 21;

    /// <summary>
    /// PVM iš sumos su PVM: suma × tarifas / (100 + tarifas), pvz., 12,10 € ir 21 % → 2,10 €.
    /// AwayFromZero – įprastas apvalinimas (0,045 → 0,05), kurio tikisi buhalterija.
    /// </summary>
    public static decimal FromGross(decimal gross, int ratePercent) =>
        Math.Round(gross * ratePercent / (100m + ratePercent), 2, MidpointRounding.AwayFromZero);

    /// <summary>Didžiausia leistina PVM suma, kai ją pataiso žmogus: kaip jei visa suma būtų su 21 % PVM.</summary>
    public static decimal MaxVat(decimal gross) => FromGross(gross, MaxRate);

    /// <summary>Numatytasis tarifas formoje: apgyvendinimui 12 %, kitoms kategorijoms 21 %. Žmogus gali pataisyti.</summary>
    public static int DefaultRate(ExpenseCategory category) =>
        category == ExpenseCategory.Apgyvendinimas ? 12 : MaxRate;
    /// <summary>Atskaitomas PVM ataskaitai: tik PVM sąskaitai faktūrai (R14), reprezentacijai – 50 % (R15).</summary>
    public static decimal Deductible(decimal vatAmount, DocumentType documentType, ExpenseCategory category)
    {
        if (documentType != DocumentType.PvmSaskaitaFaktura)
        {
            return 0m;
        }

        return category == ExpenseCategory.Reprezentacija
            ? Math.Round(vatAmount / 2m, 2, MidpointRounding.AwayFromZero)
            : vatAmount;
    }
}
