namespace ExpenseFlow.Application.Entities;

/// <summary>
/// The fields of the expense form, for creating and correcting. VatAmount = null means that VAT is calculated from the rate.
/// </summary>
public sealed record ExpenseDetails(
    int VendorId,
    int ProjectId,
    DateOnly ExpenseDate,
    decimal Amount,
    int VatRate,
    decimal? VatAmount,
    ExpenseCategory Category,
    DocumentType DocumentType,
    string Description,
    string? Participants,
    string ReceiptNumber,
    bool BuyerNamed = false,
    bool CompanyCard = false);
