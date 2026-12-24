namespace ExpenseFlow.Application.Interfaces;

/// <summary>Draws one expense with its documents as a file that can be archived or printed.</summary>
public interface IExpenseSheetPdf
{
    byte[] Generate(ExpenseSheet sheet);
}

/// <summary>Everything that goes on the sheet. CreatedAt is in UTC.</summary>
public sealed record ExpenseSheet(Company Company, ExpenseDetailsDto Expense, IReadOnlyList<SheetDocument> Documents, DateTime CreatedAt);

/// <summary>A document of the expense. Content is null when its file is missing on the disk.</summary>
public sealed record SheetDocument(string FileName, string ContentType, byte[]? Content);
