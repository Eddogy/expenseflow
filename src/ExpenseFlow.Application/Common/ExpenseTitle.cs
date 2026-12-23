namespace ExpenseFlow.Application.Common;

/// <summary>What an expense is called in lists: the vendor, or the country of the trip when it is a per diem.</summary>
public static class ExpenseTitle
{
    public static string Of(string? vendorName, string? tripCountryCode) =>
        tripCountryCode is null ? vendorName ?? string.Empty : Texts.Get("Per diem: {0}", PerDiemRates.NameOf(tripCountryCode));
}
