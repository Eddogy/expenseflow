namespace ExpenseFlow.Application.Common;

/// <summary>What part of the official rate this company pays.</summary>
public sealed record PerDiemPolicy(PerDiemBasis Basis, int Percent)
{
    private const int LongTripDays = 7;

    public static readonly PerDiemPolicy Official = new(PerDiemBasis.Official, 100);

    public int PercentFor(int days) => Basis switch
    {
        PerDiemBasis.CollectiveAgreement => Percent,
        PerDiemBasis.CompanyPolicy when days >= LongTripDays => Percent,
        _ => 100,
    };

    public static int LeastPercent(PerDiemBasis basis) => basis switch
    {
        PerDiemBasis.CollectiveAgreement => 50,
        PerDiemBasis.CompanyPolicy => 65,
        _ => 100,
    };

    public bool IsAllowed => Percent <= 100 && Percent >= LeastPercent(Basis);
}
