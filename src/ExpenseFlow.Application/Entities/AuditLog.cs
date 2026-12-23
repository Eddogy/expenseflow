namespace ExpenseFlow.Application.Entities;

/// <summary>
/// An audit entry: who changed what and when. Entries are only added. The description says only what changed, without
/// personal data (e.g. the IBAN itself is not written).
/// </summary>
public class AuditLog
{
    // long, because the log grows fast
    public long Id { get; private set; }

    public DateTime OccurredAt { get; init; }

    // No foreign key: the entry must stay even after the account is deleted
    public string? UserId { get; init; }

    public string Action { get; init; } = string.Empty;
    public string EntityType { get; init; } = string.Empty;
    public string EntityId { get; init; } = string.Empty;
    public string? Details { get; init; }

    /// <summary>Values of Details as JSON, so that the entry can be read in either language (see LocalizedText).</summary>
    public string? DetailsArgs { get; init; }
}
