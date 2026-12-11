using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Audit;

/// <summary>
/// Audito žurnalo rašytojas (IAuditLog realizacija). Įrašas tik PRIDEDAMAS į duomenų bazės kontekstą, o išsaugomas
/// kartu su pačiu pakeitimu vienu SaveChanges, todėl įrašomi abu arba nė vienas: negali būti pakeitimo be pėdsako.
/// Aprašas turi būti be asmens duomenų (pvz., pats IBAN nerašomas).
/// </summary>
public sealed class AuditLogWriter(IAppDbContext db, ICurrentUser user, TimeProvider time) : IAuditLog
{
    public void Add(string action, string entityType, string entityId, string? details = null) =>
        db.AuditLogs.Add(new AuditLog
        {
            OccurredAt = time.GetUtcNow().UtcDateTime,
            UserId = user.UserId,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Details = details,
        });
}
