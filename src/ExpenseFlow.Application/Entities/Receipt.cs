namespace ExpenseFlow.Application.Entities;

/// <summary>
/// Išlaidą pagrindžiančio dokumento (čekio, sąskaitos) failo aprašas; pats failas saugomas ne DB.
/// Nekeičiamas: klaidingą failą pašaliname ir įkeliame iš naujo.
/// </summary>
public class Receipt : Entity
{
    public int ExpenseId { get; init; }
    public Expense Expense { get; init; } = null!;

    /// <summary>Originalus vardas – tik rodymui; diske failas pagal jį nesaugomas.</summary>
    public string FileName { get; init; } = string.Empty;

    /// <summary>Atsitiktinis serverio vardas (GUID), kad nebūtų galima perrašyti ar atspėti svetimo failo.</summary>
    public string StoredName { get; init; } = string.Empty;

    public string ContentType { get; init; } = string.Empty;
    public long FileSize { get; init; }

    /// <summary>Turinio SHA-256 – pagal jį randamas tas pats failas, pateiktas antrą kartą.</summary>
    public string? Sha256 { get; init; }

    public DateTime UploadedAt { get; init; }

    // Čekio atpažinimas telefone: tik pasiūlymai, naudotojas juos patvirtina formoje
    public decimal? RecognizedAmount { get; init; }
    public DateOnly? RecognizedDate { get; init; }
    public string? RecognizedVendor { get; init; }
    public RecognitionStatus RecognitionStatus { get; init; }
}
