using System.Globalization;
using System.Text;
using ExpenseFlow.Application.Enums;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using static ExpenseFlow.Infrastructure.Seed.Documents.InvoiceParts;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>A flight or a train: the ticket at the top, the invoice for it below.</summary>
internal static class TicketInvoice
{
    public static void Compose(IContainer container, SampleSale sale, IReadOnlyList<Leg> legs)
    {
        var colour = sale.Seller.Colour;
        var isTrain = sale.Type == DocumentType.Other;
        container.Column(column =>
        {
            column.Item().Background(colour).PaddingHorizontal(Side).PaddingTop(30).PaddingBottom(26).DefaultTextStyle(style => style.FontColor("#ffffff")).Row(row =>
            {
                row.Spacing(10);
                row.AutoItem().AlignMiddle().Mark(sale.Seller, "#ffffff", 32);
                row.RelativeItem().AlignMiddle().Text(sale.Seller.Brand).FontSize(20).Bold();
                row.AutoItem().AlignMiddle().Column(right =>
                {
                    right.Item().AlignRight().Text(TitleOf(sale.Type)).Bold();
                    right.Item().AlignRight().Text($"Nr. {sale.Number}, {Date(sale.SoldAt)}");
                });
            });

            column.Item().PaddingHorizontal(Side).PaddingTop(26).Row(row =>
            {
                row.Spacing(24);
                row.RelativeItem().Column(ticket =>
                {
                    ticket.Item().Row(facts =>
                    {
                        facts.RelativeItem(1.4f).Fact(sale.Lines[0].Quantity > 1 ? $"Keleiviai: {Number(sale.Lines[0].Quantity)}" : "Keleivis", sale.Person ?? sale.Buyer.Name);
                        facts.RelativeItem().Fact("Užsakymo kodas", BookingCode(sale));
                        facts.RelativeItem().Fact(isTrain ? "Klasė" : "Bagažas", isTrain ? "2" : sale.Lines.Any(line => line.Name.StartsWith("Registruotas", StringComparison.Ordinal)) ? "20 kg ir rankinis" : "Tik rankinis");
                    });
                    foreach (var leg in legs)
                    {
                        ticket.Item().PaddingTop(16).Element(cell => Route(cell, leg, colour, isTrain));
                    }
                });
                row.ConstantItem(92).AlignRight().Width(92).Height(92).Svg(QrCode());
            });

            column.Item().PaddingTop(26).LineHorizontal(1).LineColor(Hairline).LineDashPattern([5f, 4f]);

            column.Item().PaddingHorizontal(Side).PaddingTop(24).Column(body =>
            {
                body.Item().Row(row =>
                {
                    row.Spacing(30);
                    row.RelativeItem().Party("Pardavėjas", sale.Seller);
                    row.RelativeItem().Party("Pirkėjas", sale.Buyer);
                });
                body.Item().PaddingTop(22).BorderBottom(1).BorderColor(Black).PaddingBottom(5).Row(row =>
                {
                    row.RelativeItem().Text("Paslauga").FontSize(8).FontColor(Grey);
                    row.AutoItem().Text("Suma su PVM").FontSize(8).FontColor(Grey);
                });
                foreach (var line in sale.Lines)
                {
                    body.Item().BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(7).Row(row =>
                    {
                        row.RelativeItem().Text(line.Quantity == 1 ? line.Name : $"{line.Name}, {Number(line.Quantity)} × {Euro(line.Price)}");
                        row.AutoItem().Text(Euro(line.Total));
                    });
                }

                body.Item().PaddingTop(18).Row(row =>
                {
                    row.Spacing(40);
                    row.RelativeItem().Payment(sale);
                    row.ConstantItem(200).Totals(sale, colour);
                });
            });
        });
    }

    private static void Route(IContainer container, Leg leg, string colour, bool isTrain) =>
        container.Border(0.7f).BorderColor(Hairline).CornerRadius(5).PaddingVertical(11).PaddingHorizontal(14).Column(column =>
        {
            column.Item().Row(row =>
            {
                row.RelativeItem().Element(cell => Stop(cell, leg.From, leg.Leaves));
                row.ConstantItem(70).AlignMiddle().PaddingRight(12).LineHorizontal(1.4f).LineColor(colour);
                row.RelativeItem().Element(cell => Stop(cell, leg.To, leg.Arrives));
            });
            column.Item().PaddingTop(5).Text($"{Date(leg.Leaves)}, {(isTrain ? "traukinys" : "skrydis")} {leg.Number}, {(leg.Seats.Contains(',', StringComparison.Ordinal) ? "vietos" : "vieta")} {leg.Seats}")
                .FontSize(8.5f).FontColor(Grey);
        });

    private static void Stop(IContainer container, Station station, DateTime time) => container.Column(column =>
    {
        column.Item().Text(text =>
        {
            text.Span(time.ToString("HH:mm", CultureInfo.InvariantCulture)).FontSize(17).Bold();
            text.Span(station.Code is null ? "" : $"  {station.Code}").FontSize(12).FontColor(Grey);
        });
        column.Item().Text(station.City);
    });

    private static string BookingCode(SampleSale sale)
    {
        const string letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // without the ones that are easy to mix up
        var random = sale.Details();
        return string.Concat(Enumerable.Range(0, 6).Select(_ => letters[random.Next(letters.Length)]));
    }

    private static string QrCode()
    {
        var rows = SampleAssets.Lines("qr.txt");
        var path = new StringBuilder();
        foreach (var (y, row) in rows.Index())
        {
            foreach (var (x, dot) in row.Index())
            {
                if (dot == '#')
                {
                    path.Append(CultureInfo.InvariantCulture, $"M{x} {y}h1v1h-1z");
                }
            }
        }

        return $"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {rows.Length} {rows.Length}"><path d="{path}" fill="{Black}"/></svg>""";
    }
}
