namespace ExpenseFlow.Application.Interfaces;

/// <summary>Ends the sessions of a user: an employee made inactive must leave the system at once.</summary>
public interface IAccountSessions
{
    Task InvalidateAsync(string userId, CancellationToken ct = default);

    /// <summary>After an employee is deleted, the account loses all roles and its sessions end.</summary>
    Task RevokeAccessAsync(string userId, CancellationToken ct = default);
}
