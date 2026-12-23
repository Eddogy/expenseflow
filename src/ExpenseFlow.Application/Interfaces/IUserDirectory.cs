namespace ExpenseFlow.Application.Interfaces;

/// <summary>Paskyrų duomenys suvestinėms ir audito žurnalui (skaitymas); įgyvendina prisijungimo sistemos sluoksnis.</summary>
public interface IUserDirectory
{
    /// <summary>Paskyros, laukiančios administratoriaus: nesusietos su darbuotoju arba be vaidmens.</summary>
    Task<int> CountPendingAccountsAsync(CancellationToken ct = default);

    /// <summary>Tos pačios laukiančios paskyros (Id ir el. paštas) – „Reikia jūsų dėmesio“ sąrašui.</summary>
    Task<IReadOnlyList<(string Id, string Email)>> ListPendingAccountsAsync(CancellationToken ct = default);

    Task<int> CountAccountsAsync(CancellationToken ct = default);

    /// <summary>Paskyros Id → el. paštas (audito žurnalui rodyti žmogui suprantamai).</summary>
    Task<IReadOnlyDictionary<string, string>> GetEmailsAsync(IEnumerable<string> userIds, CancellationToken ct = default);

    /// <summary>Ar paskyra turi vaidmenį (pvz., ar parinktas vadovas tikrai turi vadovo vaidmenį).</summary>
    Task<bool> IsInRoleAsync(string userId, string role, CancellationToken ct = default);

    /// <summary>Accounts holding a role, for example to offer only real managers in a form.</summary>
    Task<IReadOnlyList<string>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default);
}
