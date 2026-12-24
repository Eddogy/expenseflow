namespace ExpenseFlow.Application.Entities;

/// <summary>
/// The description of a file that proves an expense (a receipt, an invoice); the file itself is not in the database.
/// It never changes: a wrong file is removed and uploaded again.
/// </summary>
public class Receipt : Entity
{
    public int ExpenseId { get; init; }
    public Expense Expense { get; init; } = null!;

    /// <summary>The original name, only for showing; the file on the disk has another name.</summary>
    public string FileName { get; init; } = string.Empty;

    /// <summary>A random name given by the server (GUID), so that nobody can overwrite or guess somebody else's file.</summary>
    public string StoredName { get; init; } = string.Empty;

    public string ContentType { get; init; } = string.Empty;
    public long FileSize { get; init; }

    /// <summary>SHA-256 of the content: it finds the same file submitted a second time.</summary>
    public string? Sha256 { get; init; }

    public DateTime UploadedAt { get; init; }

    // What the phone recognised: only suggestions, the user confirms them in the form
    public decimal? RecognizedAmount { get; init; }
    public DateOnly? RecognizedDate { get; init; }
    public string? RecognizedVendor { get; init; }
    public RecognitionStatus RecognitionStatus { get; init; }
}
