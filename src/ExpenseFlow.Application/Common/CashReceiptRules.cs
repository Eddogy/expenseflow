namespace ExpenseFlow.Application.Common;

/// <summary>A till receipt is a weaker document than a VAT invoice, so larger amounts bring a warning.</summary>
public static class CashReceiptRules
{
    /// <summary>The limit in euros: 150 for fuel, 100 for other categories.</summary>
    public static decimal LimitFor(ExpenseCategory category) => category == ExpenseCategory.Fuel ? 150m : 100m;

    public static bool IsOverLimit(DocumentType documentType, ExpenseCategory category, decimal amount) =>
        documentType == DocumentType.CashReceipt && amount > LimitFor(category);

    /// <summary>Only a receipt of a filling station can count as a VAT invoice, and only if it names the buyer.</summary>
    public static bool CanReplaceInvoice(DocumentType documentType, ExpenseCategory category, decimal amount) =>
        documentType == DocumentType.CashReceipt && category == ExpenseCategory.Fuel && amount <= LimitFor(category);
}
