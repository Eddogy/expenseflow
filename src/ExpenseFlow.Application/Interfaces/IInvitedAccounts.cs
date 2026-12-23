namespace ExpenseFlow.Application.Interfaces;

/// <summary>Accounts of people the administrator adds. They have no password, so nobody can sign in until the person opens the invitation.</summary>
public interface IInvitedAccounts
{
    /// <summary>Which of these emails already have an account, for example because the person has registered.</summary>
    Task<IReadOnlySet<string>> WhichExistAsync(IReadOnlyCollection<string> emails, CancellationToken ct = default);

    /// <summary>Returns the Id of the new account.</summary>
    Task<string> CreateAsync(string email, IReadOnlyCollection<string> roles, CancellationToken ct = default);
}
