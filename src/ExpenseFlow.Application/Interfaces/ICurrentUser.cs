namespace ExpenseFlow.Application.Interfaces;

/// <summary>Prisijungęs naudotojas. Kaip jis atpažintas (slapukas ar JWT), sprendžia API sluoksnis.</summary>
public interface ICurrentUser
{
    /// <summary>Paskyros Id arba null, jei neprisijungta.</summary>
    string? UserId { get; }

    string? Email { get; }

    /// <summary>Naudotojo vaidmenys (žr. AppRoles).</summary>
    IReadOnlyList<string> Roles { get; }

    bool IsInRole(string role);

    /// <summary>Su paskyra susietas darbuotojas (null – paskyra dar nesusieta su darbuotoju).</summary>
    Task<CurrentEmployee?> GetEmployeeAsync(CancellationToken ct = default);
}

public sealed record CurrentEmployee(int Id, string FullName, bool IsActive);
