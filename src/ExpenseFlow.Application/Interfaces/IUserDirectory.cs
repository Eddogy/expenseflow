namespace ExpenseFlow.Application.Interfaces;

/// <summary>Reading account data for summaries and the audit log; implemented by the sign-in layer.</summary>
public interface IUserDirectory
{
    /// <summary>Accounts waiting for the administrator: not linked with an employee, or without a role.</summary>
    Task<int> CountPendingAccountsAsync(CancellationToken ct = default);

    /// <summary>The same waiting accounts (Id and email), for the list of "Needs your attention".</summary>
    Task<IReadOnlyList<(string Id, string Email)>> ListPendingAccountsAsync(CancellationToken ct = default);

    /// <summary>Active people who cannot sign in yet: without an account, or invited and still without a password.</summary>
    Task<int> CountNotJoinedAsync(CancellationToken ct = default);

    Task<int> CountAccountsAsync(CancellationToken ct = default);

    /// <summary>Account Id → email (so that people can read the audit log).</summary>
    Task<IReadOnlyDictionary<string, string>> GetEmailsAsync(IEnumerable<string> userIds, CancellationToken ct = default);

    /// <summary>Does the account have the role (e.g. does the chosen manager really have the manager role)?</summary>
    Task<bool> IsInRoleAsync(string userId, string role, CancellationToken ct = default);

    /// <summary>Accounts holding a role, for example to offer only real managers in a form.</summary>
    Task<IReadOnlyList<string>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default);
}
