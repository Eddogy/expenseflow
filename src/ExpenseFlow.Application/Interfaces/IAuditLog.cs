namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// The entry is saved together with the change itself (one SaveChanges), so there is no change without a trace.
/// </summary>
public interface IAuditLog
{
    void Add(string action, string entityType, string entityId, LocalizedText? details = null);
}
