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

        using var print = _printer.Value.Print(sale, sale.Details());
        return new SampleFile(_photographer.Value.Photograph(print, photoSeed), "image/jpeg", ".jpg");
    }
}
