namespace ExpenseFlow.Application.Interfaces;

/// <summary>Nutraukia naudotojo sesijas: deaktyvuotas darbuotojas turi būti iškart „išmestas“ iš sistemos.</summary>
public interface IAccountSessions
{
    Task InvalidateAsync(string userId, CancellationToken ct = default);

    /// <summary>Ištrynus darbuotoją paskyra netenka visų vaidmenų, o jos sesijos nutraukiamos.</summary>
    Task RevokeAccessAsync(string userId, CancellationToken ct = default);
}
