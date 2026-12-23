namespace ExpenseFlow.Application.Entities;

/// <summary>
/// A refresh token of the app. The database keeps only its SHA-256 hash, so that tokens from a stolen database are useless.
/// </summary>
public class RefreshToken : Entity
{
    public string UserId { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; } // null: not revoked yet
    public string? ReplacedByHash { get; set; }

    /// <summary>Neither revoked nor expired. Time is a parameter, so that it is easy to test.</summary>
    public bool IsActive(DateTime utcNow) => RevokedAt is null && ExpiresAt > utcNow;
}
