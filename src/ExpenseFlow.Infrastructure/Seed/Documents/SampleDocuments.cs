using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// Creates documents for the demo company. Till receipts become phone photos, invoices become PDF files, as in real life:
/// receipts are photographed, invoices arrive by e-mail.
/// </summary>
public sealed class SampleDocuments
{
    // Fonts and textures are decoded only when the first receipt is needed
    private readonly Lazy<ReceiptPrinter> _printer = new(() => new ReceiptPrinter());
    private readonly Lazy<ReceiptPhotographer> _photographer = new(() => new ReceiptPhotographer());

    /// <param name="photoSeed">Different seeds give different photos of the same receipt.</param>
    public SampleFile Create(SampleSale sale, int photoSeed)
    {
        if (sale.Type != DocumentType.CashReceipt)
        {
            return new SampleFile(InvoicePdf.Create(sale), "application/pdf", ".pdf");
        }

        using var print = _printer.Value.Print(sale, PrintSeed(sale));
        return new SampleFile(_photographer.Value.Photograph(print, photoSeed), "image/jpeg", ".jpg");
    }

    // Card and terminal numbers belong to the receipt, so they must not change between photos.
    // string.GetHashCode is different on every start, therefore a simple hash of our own.
    private static int PrintSeed(SampleSale sale) =>
        (sale.Seller.CompanyCode + sale.Number).Aggregate(17, (hash, c) => unchecked(hash * 31 + c));
}
