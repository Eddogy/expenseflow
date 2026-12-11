namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// Įrašas išsaugomas kartu su pačiu pakeitimu (vienu SaveChanges), todėl pakeitimo be pėdsako nebūna.
/// </summary>
public interface IAuditLog
{
    void Add(string action, string entityType, string entityId, string? details = null);
}
