using System.Globalization;
using ExpenseFlow.Application.Enums;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using static ExpenseFlow.Infrastructure.Seed.Documents.InvoiceParts;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>Goods with their codes, or the services of a month when the seller is a phone company.</summary>
internal static class ShopInvoice
{
    public static void Compose(IContainer container, SampleSale sale)
    {
        var colour = sale.Seller.Colour;
        var isPhone = sale.Category == ExpenseCategory.Communications;
        var random = sale.Details();
        container.Column(column =>
        {
            column.Item().Element(cell => isPhone ? cell.Background(colour) : cell).PaddingHorizontal(Side).PaddingTop(isPhone ? 30 : 42).PaddingBottom(isPhone ? 26 : 0).Row(row =>
            {
                row.Spacing(10);
                row.AutoItem().AlignMiddle().Mark(sale.Seller, isPhone ? "#ffffff" : colour, 30);
                row.RelativeItem().AlignMiddle().Text(sale.Seller.Brand).FontSize(19).Black().FontColor(isPhone ? "#ffffff" : Black).LetterSpacing(-0.01f);
                row.AutoItem().AlignMiddle().Text(sale.Seller.Address).FontSize(8.5f).FontColor(isPhone ? "#ffffff" : Grey);
            });

            column.Item().PaddingHorizontal(Side).PaddingTop(34).Column(body =>
            {
                body.Item().Text(TitleOf(sale.Type)).FontSize(22).Bold().LetterSpacing(-0.01f);
                body.Item().Text($"Nr. {sale.Number}").FontSize(12).FontColor(Grey);

                body.Item().PaddingTop(20).BorderTop(0.5f).BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(9).Row(row =>
                {
                    row.RelativeItem().Fact("Išrašyta", Date(sale.SoldAt));
                    row.RelativeItem().Fact(isPhone ? "Sutartis" : "Užsakymas", $"{random.Next(2_000_000, 9_999_999)}");
                    row.RelativeItem().Fact(isPhone ? "Laikotarpis" : "Pristatymas", isPhone ? Month(sale.SoldAt) : "Kurjeriu į biurą");
                    row.RelativeItem().Fact("Apmokėjimas", "Banko kortele");
                });

                body.Item().PaddingTop(20).Row(row =>
                {
                    row.Spacing(30);
                    row.RelativeItem().Party("Pardavėjas", sale.Seller);
                    row.RelativeItem().Party("Pirkėjas", sale.Buyer);
                });

                body.Item().PaddingTop(26).Element(cell => Goods(cell, sale, isPhone));

                body.Item().PaddingTop(20).Row(row =>
                {
                    row.Spacing(40);
                    row.RelativeItem().Payment(sale);
                    row.ConstantItem(200).Totals(sale, colour);
                });
            });
        });
    }

    private static void Goods(IContainer container, SampleSale sale, bool isPhone) => container.Table(table =>
    {
        table.ColumnsDefinition(columns =>
        {
            columns.ConstantColumn(isPhone ? 22 : 62);
            columns.RelativeColumn();
            columns.ConstantColumn(56);
            columns.ConstantColumn(72);
            columns.ConstantColumn(78);
        });
        table.Header(header =>
        {
            Head(header, isPhone ? "Nr." : "Prekės kodas");
            Head(header, isPhone ? "Paslauga" : "Pavadinimas");
            Head(header, "Kiekis").AlignRight();
            Head(header, "Kaina su PVM").AlignRight();
            Head(header, "Suma su PVM").AlignRight();
        });
        foreach (var (index, line) in sale.Lines.Index())
        {
            Cell(isPhone ? $"{index + 1}" : CodeOf(line.Name)).FontColor(Grey);
            Cell(line.Name).SemiBold();
            Cell($"{Number(line.Quantity)} {line.Unit ?? "vnt."}").AlignRight();
            Cell(Money(line.Price)).AlignRight();
            Cell(Money(line.Total)).AlignRight();
        }

        static TextBlockDescriptor Head(TableCellDescriptor header, string text) =>
            header.Cell().BorderBottom(1.2f).BorderColor(Black).PaddingBottom(5).Text(text).FontSize(8).FontColor(Grey);
        TextBlockDescriptor Cell(string text) =>
            table.Cell().BorderBottom(0.5f).BorderColor(Hairline).PaddingVertical(8).Text(text);
    });

    /// <summary>The same product has the same code on every invoice.</summary>
    private static string CodeOf(string product) => $"{product.Aggregate(7u, (hash, c) => unchecked(hash * 31 + c)) % 900_000 + 100_000}";

    private static string Month(DateTime day)
    {
        var first = new DateTime(day.Year, day.Month, 1).AddMonths(-1); // a phone company bills the month that has passed
        return string.Create(CultureInfo.InvariantCulture, $"{first:yyyy-MM-dd} – {first.AddMonths(1).AddDays(-1):MM-dd}");
    }
}
