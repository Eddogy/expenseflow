namespace ExpenseFlow.Application.Services;

public interface IExpenseSheetService
{
    Task<FileDownload> GetPdfAsync(int expenseId, CancellationToken ct);
}

/// <summary>One expense in one file: its data, who decided what and when, and the documents that prove it.</summary>
public sealed class ExpenseSheetService(
    IExpenseService expenses, IReceiptService receipts, ICompanyService companies, IExpenseSheetPdf pdf, TimeProvider time) : IExpenseSheetService
{
    public async Task<FileDownload> GetPdfAsync(int expenseId, CancellationToken ct)
    {
        // The usual services check the rights, so the file cannot show more than the page does
        var expense = await expenses.GetAsync(expenseId, ct);
        var documents = new List<SheetDocument>();
        foreach (var receipt in expense.Receipts)
        {
            documents.Add(new SheetDocument(receipt.FileName, receipt.ContentType, await ReadAsync(receipt.Id, ct)));
        }

        var sheet = new ExpenseSheet(await companies.CurrentAsync(ct), expense, documents, LtTime.UtcNow(time));
        return new FileDownload(new MemoryStream(pdf.Generate(sheet)), "application/pdf", $"ExpenseFlow_{expenseId}.pdf");
    }

    private async Task<byte[]?> ReadAsync(int receiptId, CancellationToken ct)
    {
        try
        {
            var file = await receipts.GetFileAsync(receiptId, ct);
            await using var content = file.Content;
            using var copy = new MemoryStream();
            await content.CopyToAsync(copy, ct);
            return copy.ToArray();
        }
        catch (NotFoundException) // the file is gone from the disk: the sheet says so, and the rest of it is still needed
        {
            return null;
        }
    }
}
