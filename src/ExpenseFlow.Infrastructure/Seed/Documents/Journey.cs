using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>One flight or train. Times are local, as they are printed on tickets.</summary>
internal sealed record Leg(Station From, Station To, DateTime Leaves, DateTime Arrives, string Number, string Seats);

/// <param name="Minutes">From Kaunas or Vilnius. An airport has a code, a railway station does not.</param>
/// <param name="HoursBehind">How far its clock is behind the Lithuanian one.</param>
internal sealed record Station(string City, string? Code, int Minutes, int HoursBehind);

/// <summary>What stands behind the words "Skrydis Kaunas–Dublinas–Kaunas": where, when and on which seat.</summary>
internal static class Journey
{
    private static readonly Dictionary<string, Station> Stations = new Station[]
    {
        new("Kaunas", "KUN", 0, 0), new("Vilnius", "VNO", 0, 0), new("Ryga", "RIX", 50, 0), new("Dublinas", "DUB", 185, 2),
        new("Londonas", "STN", 165, 2), new("Kopenhaga", "CPH", 80, 1), new("Telšiai", null, 154, 0),
    }.ToDictionary(station => station.City);

    /// <summary>Null when the line is not about a flight or a train.</summary>
    public static IReadOnlyList<Leg>? Of(SampleSale sale)
    {
        var isTrain = sale.Type == DocumentType.Other;
        var routes = sale.Lines
            .Where(line => isTrain || line.Name.StartsWith("Skrydis ", StringComparison.Ordinal))
            .Select(line => line.Name.Replace("Skrydis ", "", StringComparison.Ordinal).Split(',')[0].Split('–'))
            .ToList();
        if (routes.Count == 0 || !routes.SelectMany(cities => cities).All(Stations.ContainsKey))
        {
            return null;
        }

        var random = sale.Details();
        var passengers = (int)sale.Lines[0].Quantity;
        var day = sale.SoldAt.Date.AddDays(isTrain ? 1 : random.Next(6, 15));
        var carrier = isTrain ? "" : $"{sale.Number.Split('-')[0]} ";
        var legs = new List<Leg>();
        foreach (var (from, to) in routes.SelectMany(cities => cities.Zip(cities.Skip(1))))
        {
            var (start, end) = isTrain ? (Stations[from] with { Code = null }, Stations[to] with { Code = null }) : (Stations[from], Stations[to]);
            // Out in the morning, back in the evening of the same or of the next day
            var leaves = day.AddDays(legs.Count == 0 || isTrain ? 0 : 1).AddMinutes(legs.Count == 0 ? 385 + 5 * random.Next(30) : 990 + 5 * random.Next(30));
            var arrives = leaves.AddMinutes(Math.Max(start.Minutes, end.Minutes)).AddHours(start.HoursBehind - end.HoursBehind);
            var row = random.Next(4, 28);
            legs.Add(new Leg(start, end, leaves, arrives, $"{carrier}{random.Next(200, 890)}", string.Join(", ", Enumerable.Range(0, passengers).Select(i => $"{row}{(char)('B' + i)}"))));
        }

        return legs;
    }
}
