namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// Pavedimas siunčiamas į banką, o mokėjimo numeris grįžta automatiškai. Dabar prijungtas imituotas bankas;
/// tikram bankui pakaktų kitos šios sąsajos klasės.
/// </summary>
public interface IBankGateway
{
    /// <summary>Išsiunčia vieną pavedimą. Bankas jį priima (grąžina numerį) arba atmeta (grąžina priežastį).</summary>
    Task<BankTransferResult> SendTransferAsync(BankTransfer transfer, CancellationToken ct = default);
}

/// <summary>EndToEndId – mūsų numeris, pagal kurį banko išraše atpažįstama išlaida.</summary>
public sealed record BankTransfer(string BeneficiaryName, string BeneficiaryIban, decimal Amount, string Description, string EndToEndId);

/// <summary>Banko atsakymas: priimta su mokėjimo numeriu ARBA atmesta su priežastimi (lietuviškai, rodoma buhalteriui).</summary>
public sealed record BankTransferResult(bool Accepted, string? Reference, string? RejectReason)
{
    public static BankTransferResult Ok(string reference) => new(true, reference, null);
    public static BankTransferResult Rejected(string reason) => new(false, null, reason);
}
