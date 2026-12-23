using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Infrastructure.Storage;

/// <summary>
/// Document files on the disk of the server, outside wwwroot. The path comes from the setting Storage:ReceiptsPath.
/// The server always makes the file name, so user input never gets into the path.
/// </summary>
public sealed class LocalReceiptStorage(IOptions<StorageOptions> options) : IReceiptStorage
{
    private readonly string _root = options.Value.ReceiptsPath;

    public async Task SaveAsync(string storedName, Stream content, CancellationToken ct = default)
    {
        Directory.CreateDirectory(_root);
        var path = PathFor(storedName);

        // CreateNew: if a file with this name exists, it is an error, and the other file is not touched
        var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        try
        {
            await using (file)
            {
                await content.CopyToAsync(file, ct);
            }
        }
        catch
        {
            // If writing breaks off, half a file must not stay without a database record
            File.Delete(path);
            throw;
        }
    }

    public Task<Stream?> OpenReadAsync(string storedName, CancellationToken ct = default)
    {
        var path = PathFor(storedName);
        Stream? stream = File.Exists(path)
            ? new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, bufferSize: 81920, useAsync: true)
            : null;
        return Task.FromResult(stream);
    }

    public Task DeleteAsync(string storedName, CancellationToken ct = default)
    {
        var path = PathFor(storedName);
        if (File.Exists(path))
        {
            File.Delete(path);
        }

        return Task.CompletedTask;
    }

    /// <summary>The path is made only from the setting and the server's own name; "../" and the like are refused (path traversal).</summary>
    private string PathFor(string storedName)
    {
        var name = Path.GetFileName(storedName);
        if (name.Length == 0 || name != storedName)
        {
            throw new ArgumentException("This file name is not allowed.", nameof(storedName));
        }

        return Path.Combine(_root, name);
    }
}
