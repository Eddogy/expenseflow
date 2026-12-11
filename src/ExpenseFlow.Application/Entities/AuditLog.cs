namespace ExpenseFlow.Application.Entities;

/// <summary>
/// Audito įrašas: kas, kada ir ką pakeitė. Įrašai tik pridedami. Apraše – tik kas pasikeitė, be asmens duomenų
/// (pvz., pats IBAN nerašomas).
/// </summary>
public class AuditLog
{
    // long – žurnalas auga greitai
    public long Id { get; private set; }

    public DateTime OccurredAt { get; init; }

    // Be išorinio rakto: įrašas turi išlikti ir ištrynus paskyrą
    public string? UserId { get; init; }

    public string Action { get; init; } = string.Empty;
    public string EntityType { get; init; } = string.Empty;
    public string EntityId { get; init; } = string.Empty;
    public string? Details { get; init; }
}
