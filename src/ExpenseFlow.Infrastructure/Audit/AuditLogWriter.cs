using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Audit;

/// <summary>
/// Writes the audit log (implements IAuditLog). The entry is only ADDED to the database context and is saved
/// together with the change itself in one SaveChanges, so either both are saved or neither: no change without a trace.
/// The description must have no personal data (e.g. the IBAN itself is not written).
/// </summary>
public sealed class AuditLogWriter(IAppDbContext db, ICurrentUser user, TimeProvider time) : IAuditLog
{
    public void Add(string action, string entityType, string entityId, LocalizedText? details = null) =>
        db.AuditLogs.Add(new AuditLog
        {
            OccurredAt = time.GetUtcNow().UtcDateTime,
            UserId = user.UserId,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Details = details?.English,
            DetailsArgs = details?.ArgsAsJson(),
        });
}
