using System.Globalization;
using ExpenseFlow.Application.Enums;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>What every invoice has whoever sends it: the sign of the seller, both companies, the total and how it was paid.</summary>
internal static class InvoiceParts
{
    public const string Black = "#17201c";
    public const string Grey = "#66706b";
    public const string Hairline = "#cfd5d2";
    public const float Side = 50;

    private static readonly CultureInfo Lt = CultureInfo.GetCultureInfo("lt-LT");

    public static string TitleOf(DocumentType type) => type switch
    {
        DocumentType.VatInvoice => "PVM sąskaita faktūra",
        DocumentType.Invoice => "Sąskaita faktūra",
        _ => "Elektroninis bilietas",
    };

    public static string Money(decimal value) => value.ToString("N2", Lt);
    public static string Euro(decimal value) => $"{Money(value)} €";
    public static string Date(DateTime value) => value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string Number(decimal value) => value.ToString("0.##", Lt);

    /// <summary>The sign of the company in one colour.</summary>
    public static void Mark(this IContainer container, SampleParty seller, string colour, float size)
    {
        if (seller.Mark is { } name)
        {
            container.Width(size).Height(size).Svg(SampleAssets.Text($"mark-{name}.svg").Replace("currentColor", colour, StringComparison.Ordinal));
        }
    }

    /// <summary>A small grey word and under it what it is about.</summary>
    public static void Fact(this IContainer container, string label, string value) => container.Column(column =>
    {
        column.Item().Text(label).FontSize(8).FontColor(Grey);
        column.Item().Text(value).SemiBold();
    });

    public static void Party(this IContainer container, string label, SampleParty party) => container.Column(column =>
    {
        column.Item().PaddingBottom(3).Text(label).FontSize(8).FontColor(Grey);
        column.Item().PaddingBottom(1).Text(party.Name).FontSize(11).Bold();
        column.Item().Text(party.Address);
        column.Item().Text($"Įmonės kodas {party.CompanyCode}");
        column.Item().Text($"PVM mokėtojo kodas {party.VatCode}");
    });

    public static void Totals(this IContainer container, SampleSale sale, string colour) => container.Column(column =>
    {
        Row("Suma be PVM", sale.Net);
        Row($"PVM {sale.VatRate} %", sale.Vat);
        column.Item().PaddingTop(5).BorderTop(1.2f).BorderColor(colour).PaddingTop(7).Row(row =>
        {
            row.RelativeItem().AlignBottom().PaddingBottom(1).Text("Iš viso").Bold();
            row.AutoItem().Text(Euro(sale.Total)).FontSize(17).Bold().FontColor(colour);
        });

        void Row(string label, decimal amount) => column.Item().PaddingVertical(2).Row(row =>
        {
            row.RelativeItem().Text(label).FontColor(Grey);
            row.AutoItem().Text(Euro(amount));
        });
    });

    /// <summary>The amount in words and the card it was paid with; the sample company pays at once, so there is no due date.</summary>
    public static void Payment(this IContainer container, SampleSale sale) => container.Column(column =>
    {
        var random = sale.Details();
        column.Spacing(10);
        column.Item().Fact("Suma žodžiais", AmountInWords.Lithuanian(sale.Total));
        column.Item().Fact("Apmokėta", $"{Date(sale.SoldAt)}, banko kortele •••• {random.Next(1000, 9999)}");
        if (sale.VatRate == 0)
        {
            column.Item().Text("Tarptautinis keleivių vežimas, PVM 0 %.").FontSize(8.5f).FontColor(Grey);
        }
    });

    public static void Footer(this IContainer container, SampleSale sale) =>
        container.PaddingHorizontal(Side).BorderTop(0.5f).BorderColor(Hairline).PaddingTop(8).PaddingBottom(26)
            .DefaultTextStyle(style => style.FontSize(8).FontColor(Grey)).Row(row =>
            {
                row.RelativeItem().Text($"{sale.Seller.Name}, {sale.Seller.Address}\nDokumentas parengtas elektroniniu būdu ir galioja be parašo.");
                row.AutoItem().AlignBottom().Text("1 puslapis iš 1");
            });
}
