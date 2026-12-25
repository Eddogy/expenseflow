using ExpenseFlow.Application.Enums;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using static ExpenseFlow.Infrastructure.Seed.Documents.InvoiceParts;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>The bill of a hotel, where every night has its own line, or of a restaurant.</summary>
internal static class HotelInvoice
{
    public static void Compose(IContainer container, SampleSale sale)
    {
        var colour = sale.Seller.Colour;
        var isHotel = sale.Category == ExpenseCategory.Accommodation;
        var nights = (int)sale.Lines.Where(IsNight).Sum(line => line.Quantity);
        var random = sale.Details();
        container.PaddingHorizontal(Side).PaddingTop(44).Column(column =>
        {
            column.Item().AlignCenter().Mark(sale.Seller, colour, 38);
            column.Item().PaddingTop(10).AlignCenter().Text(sale.Seller.Brand.ToUpperInvariant()).FontSize(17).Light().LetterSpacing(0.22f).FontColor(colour);
            column.Item().PaddingTop(2).AlignCenter().Text(sale.Seller.Address).FontSize(8.5f).FontColor(Grey);

            column.Item().PaddingTop(34).Row(row =>
            {
                row.RelativeItem().Text(TitleOf(sale.Type)).FontSize(18).Light();
                row.AutoItem().AlignBottom().Text($"Nr. {sale.Number}, {Date(sale.SoldAt)}").FontColor(Grey);
            });

            column.Item().PaddingTop(10).Background(Tint(colour)).PaddingVertical(13).PaddingHorizontal(16).Row(row =>
            {
                if (isHotel)
                {
                    row.RelativeItem(1.7f).Fact("Svečias", sale.Person ?? sale.Buyer.Name);
                    row.RelativeItem().Fact("Atvykimas", Date(sale.SoldAt.AddDays(-nights)));
                    row.RelativeItem().Fact("Išvykimas", Date(sale.SoldAt));
                    row.RelativeItem(0.7f).Fact("Kambarys", $"{random.Next(2, 6)}{random.Next(1, 29):00}");
                    row.RelativeItem(0.6f).Fact("Naktys", $"{nights}");
                }
                else
                {
                    row.RelativeItem().Fact("Užsakė", sale.Person ?? sale.Buyer.Name);
                    row.RelativeItem().Fact("Stalas", $"{random.Next(2, 24)}");
                    row.RelativeItem().Fact("Svečiai", $"{Number(sale.Lines.Max(line => line.Quantity))}");
                }
            });

            column.Item().PaddingTop(22).Row(row =>
            {
                row.Spacing(30);
                row.RelativeItem().Party("Paslaugos teikėjas", sale.Seller);
                row.RelativeItem().Party("Mokėtojas", sale.Buyer);
            });

            column.Item().PaddingTop(26).Column(lines =>
            {
                lines.Item().BorderBottom(0.8f).BorderColor(colour).PaddingBottom(5).DefaultTextStyle(style => style.FontSize(8).FontColor(Grey)).Row(row =>
                {
                    row.ConstantItem(isHotel ? 78 : 0).Text(isHotel ? "Data" : "");
                    row.RelativeItem().Text(isHotel ? "Paslauga" : "Patiekalai ir gėrimai");
                    row.AutoItem().Text("Suma su PVM");
                });
                foreach (var (day, name, amount) in Rows(sale, nights))
                {
                    lines.Item().BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(7).Row(row =>
                    {
                        row.ConstantItem(isHotel ? 78 : 0).Text(isHotel ? Date(day) : "").FontColor(Grey);
                        row.RelativeItem().Text(name);
                        row.AutoItem().Text(Euro(amount));
                    });
                }
            });

            column.Item().PaddingTop(20).Row(row =>
            {
                row.Spacing(40);
                row.RelativeItem().Payment(sale);
                row.ConstantItem(200).Totals(sale, colour);
            });
            column.Item().PaddingTop(40).AlignCenter().Text(isHotel ? "Ačiū, kad apsistojote pas mus." : "Ačiū, kad buvote mūsų svečiai.").Italic().FontColor(Grey);
        });
    }

    private static bool IsNight(SampleLine line) => line.Name.EndsWith(", naktis", StringComparison.Ordinal);

    /// <summary>Nights are written one by one, everything else on the last day.</summary>
    private static IEnumerable<(DateTime Day, string Name, decimal Amount)> Rows(SampleSale sale, int nights)
    {
        foreach (var line in sale.Lines)
        {
            for (var night = 0; IsNight(line) && night < line.Quantity; night++)
            {
                yield return (sale.SoldAt.AddDays(night - nights), line.Name.Replace(", naktis", "", StringComparison.Ordinal), line.Price);
            }

            if (!IsNight(line))
            {
                yield return (sale.SoldAt, line.Quantity == 1 ? line.Name : $"{line.Name}, {Number(line.Quantity)} × {Euro(line.Price)}", line.Total);
            }
        }
    }

    /// <summary>The colour of the hotel, almost white.</summary>
    private static string Tint(string colour) => string.Concat("#14", colour.AsSpan(1));
}
