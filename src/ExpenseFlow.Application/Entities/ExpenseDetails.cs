namespace ExpenseFlow.Application.Entities;

/// <summary>
/// Išlaidos formos laukai – ir kuriant, ir taisant. VatAmount = null – PVM skaičiuojamas pagal tarifą.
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
    string ReceiptNumber);
