using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// The register gives an address as one line, "Naugarduko g. 84, Vilniaus m., Vilniaus m. sav.", and a vendor needs only the
/// city. A guess is enough: the accountant can correct it.
/// </summary>
public static partial class RegistryAddress
{
    // The register writes "of Vilnius", people write "Vilnius"
    private static readonly Dictionary<string, string> Cities = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Vilniaus"] = "Vilnius",
        ["Kauno"] = "Kaunas",
        ["Klaipėdos"] = "Klaipėda",
        ["Šiaulių"] = "Šiauliai",
        ["Panevėžio"] = "Panevėžys",
        ["Alytaus"] = "Alytus",
        ["Marijampolės"] = "Marijampolė",
        ["Mažeikių"] = "Mažeikiai",
        ["Jonavos"] = "Jonava",
        ["Utenos"] = "Utena",
        ["Kėdainių"] = "Kėdainiai",
        ["Telšių"] = "Telšiai",
        ["Visagino"] = "Visaginas",
        ["Tauragės"] = "Tauragė",
        ["Ukmergės"] = "Ukmergė",
        ["Plungės"] = "Plungė",
        ["Šilutės"] = "Šilutė",
        ["Kretingos"] = "Kretinga",
        ["Radviliškio"] = "Radviliškis",
        ["Palangos"] = "Palanga",
        ["Druskininkų"] = "Druskininkai",
        ["Rokiškio"] = "Rokiškis",
        ["Biržų"] = "Biržai",
        ["Elektrėnų"] = "Elektrėnai",
        ["Garliavos"] = "Garliava",
        ["Jurbarko"] = "Jurbarkas",
        ["Kuršėnų"] = "Kuršėnai",
        ["Vilkaviškio"] = "Vilkaviškis",
        ["Raseinių"] = "Raseiniai",
        ["Anykščių"] = "Anykščiai",
        ["Prienų"] = "Prienai",
        ["Joniškio"] = "Joniškis",
        ["Kelmės"] = "Kelmė",
        ["Varėnos"] = "Varėna",
        ["Kaišiadorių"] = "Kaišiadorys",
        ["Pasvalio"] = "Pasvalys",
        ["Zarasų"] = "Zarasai",
        ["Molėtų"] = "Molėtai",
        ["Šakių"] = "Šakiai",
        ["Trakų"] = "Trakai",
        ["Ignalinos"] = "Ignalina",
        ["Lazdijų"] = "Lazdijai",
        ["Skuodo"] = "Skuodas",
        ["Širvintų"] = "Širvintos",
        ["Šilalės"] = "Šilalė",
        ["Švenčionių"] = "Švenčionys",
        ["Kupiškio"] = "Kupiškis",
        ["Neringos"] = "Neringa",
        ["Birštono"] = "Birštonas",
        ["Kazlų Rūdos"] = "Kazlų Rūda",
    };

    public static string CityOf(string? address)
    {
        var parts = (address ?? string.Empty)
            .Split([',', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(p => PostalCode().Replace(p, string.Empty).Trim())
            .Where(p => p.Length > 1 && !p.EndsWith("sav.", StringComparison.OrdinalIgnoreCase) && !p.EndsWith("maakond", StringComparison.OrdinalIgnoreCase))
            .ToList();

        // Streets have a house number, cities do not
        var city = parts.LastOrDefault(p => !p.Any(char.IsDigit)) ?? parts.LastOrDefault() ?? string.Empty;
        var town = city.EndsWith(" m.", StringComparison.OrdinalIgnoreCase) ? city[..^3].Trim() : city;
        var name = Cities.GetValueOrDefault(town, city);
        return name.Length > 50 ? name[..50] : name; // the length of the column
    }

    [GeneratedRegex(@"\b([A-Z]{2}-)?\d{4,5}\b")]
    private static partial Regex PostalCode();
}
