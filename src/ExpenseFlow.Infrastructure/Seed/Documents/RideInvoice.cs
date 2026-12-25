using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using static ExpenseFlow.Infrastructure.Seed.Documents.InvoiceParts;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>A ride in a city: the amount first, because the app sends this right after the ride, and then from where to where.</summary>
internal static class RideInvoice
{
    private const string Ride = "Kelionė: ";

    public static void Compose(IContainer container, SampleSale sale)
    {
        var colour = sale.Seller.Colour;
        var random = sale.Details();
        var route = sale.Lines[0].Name.StartsWith(Ride, StringComparison.Ordinal) ? sale.Lines[0].Name[Ride.Length..].Split(" – ") : [];
        var minutes = 9 + (int)(sale.Total * 0.7m);
        var start = sale.SoldAt.Date.AddMinutes(430 + random.Next(600));
        container.PaddingHorizontal(Side).PaddingTop(44).Column(column =>
        {
            column.Item().Row(row =>
            {
                row.Spacing(9);
                row.AutoItem().AlignMiddle().Mark(sale.Seller, colour, 28);
                row.RelativeItem().AlignMiddle().Text(sale.Seller.Brand).FontSize(20).ExtraBold().LetterSpacing(-0.02f);
                row.AutoItem().Column(right =>
                {
                    right.Item().AlignRight().Text(TitleOf(sale.Type)).Bold();
                    right.Item().AlignRight().Text($"Nr. {sale.Number}").FontColor(Grey);
                });
            });

            column.Item().PaddingTop(36).Text(Euro(sale.Total)).FontSize(40).Bold().LetterSpacing(-0.02f).LineHeight(1);
            column.Item().PaddingTop(4).Text($"{Date(sale.SoldAt)}, {sale.Person ?? sale.Buyer.Name}").FontSize(11).FontColor(Grey);

            if (route is [var from, var to])
            {
                column.Item().PaddingTop(24).Row(row =>
                {
                    row.ConstantItem(20).PaddingTop(4).Height(48).Svg($"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 48"><path d="M6 6v36" stroke="{Hairline}" stroke-width="2"/><circle cx="6" cy="6" r="3.6" fill="#fff" stroke="{colour}" stroke-width="2.4"/><circle cx="6" cy="42" r="4.800" fill="{colour}"/></svg>""");
                    row.RelativeItem().Column(stops =>
                    {
                        stops.Item().PaddingBottom(21).Element(cell => Stop(cell, from, start));
                        stops.Item().Element(cell => Stop(cell, to, start.AddMinutes(minutes)));
                    });
                });
            }

            column.Item().PaddingTop(26).BorderTop(0.5f).BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(16).Row(row =>
            {
                row.Spacing(30);
                row.RelativeItem().Party("Pardavėjas", sale.Seller);
                row.RelativeItem().Party("Pirkėjas", sale.Buyer);
            });

            foreach (var line in sale.Lines)
            {
                column.Item().BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(9).Row(row =>
                {
                    row.RelativeItem().Text(line.Quantity == 1 ? line.Name : Rented(line));
                    row.AutoItem().Text(Euro(line.Total));
                });
            }

            column.Item().PaddingTop(20).Row(row =>
            {
                row.Spacing(40);
                row.RelativeItem().Payment(sale);
                row.ConstantItem(200).Totals(sale, colour);
            });
        });
    }

    /// <summary>"Automobilio nuoma, min." and 26 become "Automobilio nuoma, 26 min. × 0,25 €".</summary>
    private static string Rented(SampleLine line)
    {
        var comma = line.Name.LastIndexOf(", ", StringComparison.Ordinal);
        var (what, unit) = comma < 0 ? (line.Name, "") : (line.Name[..comma], $" {line.Name[(comma + 2)..]}");
        return $"{what}, {Number(line.Quantity)}{unit} × {Euro(line.Price)}";
    }

    private static void Stop(IContainer container, string place, DateTime time) => container.Row(row =>
    {
        row.ConstantItem(44).AlignMiddle().Text(time.ToString("HH:mm", CultureInfo.InvariantCulture)).FontColor(Grey);
        row.RelativeItem().Text(place).FontSize(11).SemiBold();
    });
}
