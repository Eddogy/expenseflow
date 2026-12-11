namespace ExpenseFlow.Application.Entities;

/// <summary>
/// Programėlės atnaujinimo žetonas. DB saugoma tik SHA-256 maiša, kad pavogus bazę žetonų nebūtų galima panaudoti.
/// </summary>
public class RefreshToken : Entity
{
    public string UserId { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; } // null – dar neatšauktas
    public string? ReplacedByHash { get; set; }

    /// <summary>Neatšauktas ir nepasibaigęs. Laikas perduodamas, kad būtų lengva testuoti.</summary>
    public bool IsActive(DateTime utcNow) => RevokedAt is null && ExpiresAt > utcNow;
}
