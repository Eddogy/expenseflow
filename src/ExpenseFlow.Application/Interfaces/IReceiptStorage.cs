namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// Dokumentų failų saugykla. Vardą visada sugeneruoja serveris, todėl naudotojo įvestis į failo kelią nepatenka.
/// </summary>
public interface IReceiptStorage
{
    Task SaveAsync(string storedName, Stream content, CancellationToken ct = default);

    /// <summary>Grąžina failo srautą arba null, jei failo nėra.</summary>
    Task<Stream?> OpenReadAsync(string storedName, CancellationToken ct = default);

    /// <summary>Ištrina failą; jei jo nėra – nieko nedaro.</summary>
    Task DeleteAsync(string storedName, CancellationToken ct = default);
}
