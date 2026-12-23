namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// The store of document files. The server always makes the name, so user input never gets into a file path.
/// </summary>
public interface IReceiptStorage
{
    Task SaveAsync(string storedName, Stream content, CancellationToken ct = default);

    /// <summary>Returns the stream of the file, or null if there is no file.</summary>
    Task<Stream?> OpenReadAsync(string storedName, CancellationToken ct = default);

    /// <summary>Deletes the file; does nothing if there is none.</summary>
    Task DeleteAsync(string storedName, CancellationToken ct = default);
}
