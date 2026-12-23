namespace ExpenseFlow.Application.Interfaces;

/// <summary>The signed-in user. How they were recognised (cookie or JWT) is the business of the API layer.</summary>
public interface ICurrentUser
{
    /// <summary>The Id of the account, or null if nobody is signed in.</summary>
    string? UserId { get; }

    string? Email { get; }

    /// <summary>The roles of the user (see AppRoles).</summary>
    IReadOnlyList<string> Roles { get; }

    bool IsInRole(string role);

    /// <summary>The employee linked with the account (null: not linked yet).</summary>
    Task<CurrentEmployee?> GetEmployeeAsync(CancellationToken ct = default);
}

public sealed record CurrentEmployee(int Id, string FullName, bool IsActive);
