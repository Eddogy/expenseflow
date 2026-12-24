namespace ExpenseFlow.Application.Enums;

/// <summary>
/// The document that proves an expense. VAT depends on it: it can be reclaimed only from a VAT invoice,
/// and a till receipt for a larger amount brings a warning.
/// </summary>
public enum DocumentType
{
    CashReceipt = 0,
    VatInvoice = 1,
    Invoice = 2,
    Other = 3,
    PerDiemCalculation = 4, // there is no paper: the calculation itself is the proof
}
