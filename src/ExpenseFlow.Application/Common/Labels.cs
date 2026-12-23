namespace ExpenseFlow.Application.Common;

/// <summary>Names of enum values for people, in the language of the current request.</summary>
public static class Labels
{
    public static string Of(ExpenseStatus status) => Texts.Get(status.ToString()); // the names are already plain words

    public static string Of(ExpenseCategory category) => Texts.Get(English(category));

    public static string Of(DocumentType type) => Texts.Get(English(type));

    /// <summary>The English name, for texts whose language is chosen later (the audit log).</summary>
    public static string English(ExpenseCategory category) => category switch
    {
        ExpenseCategory.Equipment => "Equipment and office supplies",
        ExpenseCategory.ClientEntertainment => "Client entertainment",
        ExpenseCategory.Communications => "Phone and internet",
        ExpenseCategory.PerDiem => "Per diem",
        _ => category.ToString(),
    };

    /// <inheritdoc cref="English(ExpenseCategory)"/>
    public static string English(DocumentType type) => type switch
    {
        DocumentType.CashReceipt => "Till receipt",
        DocumentType.VatInvoice => "VAT invoice",
        DocumentType.Other => "Other document",
        DocumentType.PerDiemCalculation => "Per diem calculation",
        _ => type.ToString(),
    };
}
