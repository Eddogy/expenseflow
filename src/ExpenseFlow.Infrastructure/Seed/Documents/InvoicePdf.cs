using System.Globalization;
using ExpenseFlow.Application.Enums;
using QuestPDF.Drawing;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>Invoices and e-tickets that sellers send by e-mail: one A4 page as PDF.</summary>
internal static class InvoicePdf
{
    private static readonly CultureInfo Lt = CultureInfo.GetCultureInfo("lt-LT");
    private static readonly string[] Accents = ["#1F4E79", "#1E6B52", "#7A2E3A", "#3E3A6D", "#8A4B08", "#2B2B2B"];

    static InvoicePdf()
    {
        QuestPDF.Settings.License = LicenseType.Community;
        foreach (var file in Enum.GetValues<SampleLogo>().Select(SampleAssets.LogoFont).Distinct())
        {
            using var stream = SampleAssets.Open(file);
            FontManager.RegisterFontFromStream(stream);
        }
    }

    public static byte[] Create(SampleSale sale)
    {
        // The colour depends on the seller, so all invoices of one company look the same
        var accent = Color.FromHex(Accents[sale.Seller.CompanyCode.Sum(c => c) % Accents.Length]);

        return Document.Create(container => container.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(1.8f, Unit.Centimetre);
            page.DefaultTextStyle(style => style.FontSize(9.5f).FontColor("#222222"));

            page.Header().Row(row =>
            {
                row.RelativeItem().Text(sale.Logo == SampleLogo.Script ? sale.Seller.Brand : sale.Seller.Brand.ToUpper(Lt))
                    .FontFamily(FontName(sale.Logo)).FontSize(26).FontColor(accent);
                row.RelativeItem().AlignRight().Column(column =>
                {
                    column.Item().AlignRight().Text(TitleOf(sale.Type)).FontSize(13).Bold();
                    column.Item().AlignRight().Text($"Nr. {sale.Number}").FontSize(11);
                    column.Item().AlignRight().Text(Date(sale.SoldAt));
                });
            });

            page.Content().PaddingTop(26).Column(column =>
            {
                column.Spacing(20);
                column.Item().Row(row =>
                {
                    row.Spacing(30);
                    row.RelativeItem().Element(cell => Party(cell, "Pardavėjas", sale.Seller, accent));
                    row.RelativeItem().Element(cell => Party(cell, "Pirkėjas", sale.Buyer, accent));
                });
                column.Item().Element(cell => Lines(cell, sale, accent));
                column.Item().AlignRight().Width(230).Element(cell => Totals(cell, sale, accent));
                column.Item().Text($"Apmokėta banko kortele {Date(sale.SoldAt)}.");
            });

            page.Foreground().PaddingTop(560).AlignTop().AlignCenter().Rotate(-14).Width(250).Element(Stamp);
        })).GeneratePdf();
    }

    private static string TitleOf(DocumentType type) => type switch
    {
        DocumentType.VatInvoice => "PVM SĄSKAITA FAKTŪRA",
        DocumentType.Invoice => "SĄSKAITA FAKTŪRA",
        _ => "ELEKTRONINIS BILIETAS",
    };

    private static void Party(IContainer container, string title, SampleParty party, Color accent) =>
        container.BorderTop(1.5f).BorderColor(accent).PaddingTop(6).Column(column =>
        {
            column.Item().Text(title).FontSize(8.5f).FontColor("#666666");
            column.Item().PaddingBottom(2).Text(party.Name).FontSize(11).Bold();
            column.Item().Text(party.Address);
            column.Item().Text($"Įmonės kodas {party.CompanyCode}");
            column.Item().Text($"PVM kodas {party.VatCode}");
        });

    private static void Lines(IContainer container, SampleSale sale, Color accent) => container.Table(table =>
    {
        table.ColumnsDefinition(columns =>
        {
            columns.ConstantColumn(24);
            columns.RelativeColumn();
            columns.ConstantColumn(56);
            columns.ConstantColumn(84);
            columns.ConstantColumn(84);
        });

        table.Header(header =>
        {
            header.Cell().Element(HeaderCell).Text("Nr.");
            header.Cell().Element(HeaderCell).Text("Pavadinimas");
            header.Cell().Element(HeaderCell).AlignRight().Text("Kiekis");
            header.Cell().Element(HeaderCell).AlignRight().Text("Kaina su PVM");
            header.Cell().Element(HeaderCell).AlignRight().Text("Suma su PVM");
        });

        foreach (var (index, line) in sale.Lines.Index())
        {
            table.Cell().Element(BodyCell).Text($"{index + 1}");
            table.Cell().Element(BodyCell).Text(line.Name);
            table.Cell().Element(BodyCell).AlignRight().Text(line.Quantity.ToString("0.##", Lt));
            table.Cell().Element(BodyCell).AlignRight().Text(Money(line.Price));
            table.Cell().Element(BodyCell).AlignRight().Text(Money(line.Total));
        }

        IContainer HeaderCell(IContainer cell) => cell.Background(accent).PaddingVertical(5).PaddingHorizontal(6)
            .DefaultTextStyle(style => style.FontColor(Colors.White).SemiBold().FontSize(8.5f));
        static IContainer BodyCell(IContainer cell) =>
            cell.BorderBottom(0.5f).BorderColor("#CCCCCC").PaddingVertical(6).PaddingHorizontal(6);
    });

    private static void Totals(IContainer container, SampleSale sale, Color accent) => container.Column(column =>
    {
        column.Spacing(4);
        Total("Suma be PVM", sale.Net);
        Total($"PVM {sale.VatRate} %", sale.Vat);
        column.Item().BorderTop(1).BorderColor(accent).PaddingTop(5).Row(row =>
        {
            row.RelativeItem().Text("Iš viso, EUR").FontSize(12).Bold();
            row.AutoItem().Text(Money(sale.Total)).FontSize(12).Bold();
        });

        void Total(string label, decimal amount) => column.Item().Row(row =>
        {
            row.RelativeItem().Text(label);
            row.AutoItem().Text(Money(amount));
        });
    });

    private static void Stamp(IContainer container) =>
        container.Border(3).BorderColor("#CC2632").Padding(3).Border(1).BorderColor("#CC2632").PaddingTop(2).PaddingBottom(5).Text(text =>
        {
            text.AlignCenter();
            text.DefaultTextStyle(style => style.FontFamily(FontName(SampleLogo.Plain)).FontColor("#CC2632").LineHeight(1));
            text.Line(RubberStamp.Text).FontSize(44);
            text.Span(RubberStamp.EnglishText).FontSize(24);
        });

    // QuestPDF finds a font by the family name stored inside the file
    private static string FontName(SampleLogo logo) => logo switch
    {
        SampleLogo.Wide => "Archivo Black",
        SampleLogo.Script => "Pacifico",
        _ => "Oswald",
    };

    private static string Money(decimal value) => value.ToString("N2", Lt);
    private static string Date(DateTime value) => value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
}
