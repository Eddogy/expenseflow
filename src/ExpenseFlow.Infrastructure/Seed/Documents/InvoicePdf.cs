using ExpenseFlow.Application.Enums;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// Invoices and tickets that sellers send by e-mail: one A4 page as PDF. A hotel writes about nights, an airline about a flight
/// and a shop about goods, so each trade has a page of its own.
/// </summary>
internal static class InvoicePdf
{
    static InvoicePdf() => QuestPDF.Settings.License = LicenseType.Community;

    public static byte[] Create(SampleSale sale) => Document
        .Create(container => container.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.DefaultTextStyle(style => style.FontFamily("Lato").FontSize(9.5f).LineHeight(1.35f).FontColor(InvoiceParts.Black));
            page.Content().Element(cell => PageOf(sale)(cell, sale));
            page.Footer().Footer(sale);
        }))
        .WithMetadata(new DocumentMetadata
        {
            Title = $"{InvoiceParts.TitleOf(sale.Type)} {sale.Number}",
            Author = sale.Seller.Name,
            Subject = "Sample document. The companies are made up, and their codes cannot belong to real ones.",
        })
        .GeneratePdf();

    private static Action<IContainer, SampleSale> PageOf(SampleSale sale) => sale.Category switch
    {
        ExpenseCategory.Accommodation or ExpenseCategory.Meals or ExpenseCategory.ClientEntertainment => HotelInvoice.Compose,
        ExpenseCategory.Transport when Journey.Of(sale) is { } journey => (container, _) => TicketInvoice.Compose(container, sale, journey),
        ExpenseCategory.Transport => RideInvoice.Compose,
        _ => ShopInvoice.Compose,
    };
}
