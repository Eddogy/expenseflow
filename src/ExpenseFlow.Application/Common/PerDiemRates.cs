using System.Globalization;
using System.Text.Json;

namespace ExpenseFlow.Application.Common;

/// <summary>A country and the most the law lets a company pay for a day there without tax, in euros.</summary>
public sealed record PerDiemCountry(string Code, string Lt, string En, int Rate)
{
    public string Name => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "lt" ? Lt : En;
}

/// <summary>
/// The official list (Government resolution no. 526) as it is in per-diem-rates.json. When a new list comes out, only that file
/// changes: every trip keeps the rate it was submitted with.
/// </summary>
public static class PerDiemRates
{
    public const string Home = "LT";

    private static readonly RateList List = Load();
    private static readonly Dictionary<string, PerDiemCountry> ByCode = List.Countries.ToDictionary(c => c.Code);

    /// <summary>The address of the resolution, so that anybody can compare.</summary>
    public static string Source => List.Source;

    /// <summary>Outside these days the list is a different one, so the amount has to be checked by a person.</summary>
    public static DateOnly From => List.From;
    public static DateOnly Until => List.Until;

    public static IReadOnlyList<PerDiemCountry> Countries => List.Countries;

    public static PerDiemCountry? Find(string? code) => ByCode.GetValueOrDefault(code ?? string.Empty);

    /// <summary>A trip of a country that has left the list still has to be shown.</summary>
    public static string NameOf(string code) => Find(code)?.Name ?? code;

    private static RateList Load()
    {
        using var stream = typeof(PerDiemRates).Assembly.GetManifestResourceStream("ExpenseFlow.PerDiemRates.json")
            ?? throw new InvalidOperationException("Embedded file per-diem-rates.json is missing.");
        return JsonSerializer.Deserialize<RateList>(stream) ?? throw new InvalidOperationException("per-diem-rates.json is empty.");
    }

    private sealed record RateList(string Source, DateOnly From, DateOnly Until, IReadOnlyList<PerDiemCountry> Countries);
}
