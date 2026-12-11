namespace ExpenseFlow.Application.Enums;

/// <summary>
/// Dokumentas, kuris pagrindžia išlaidą. Nuo tipo priklauso PVM: atskaityti galima tik pagal PVM sąskaitą faktūrą,
/// o kasos kvitas didesnei sumai sukelia įspėjimą.
/// </summary>
public enum DocumentType
{
    KasosKvitas = 0,
    PvmSaskaitaFaktura = 1,
    SaskaitaFaktura = 2,
    Kitas = 3,
}
