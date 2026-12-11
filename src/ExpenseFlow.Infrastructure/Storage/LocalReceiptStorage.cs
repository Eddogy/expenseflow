using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Infrastructure.Storage;

/// <summary>
/// Čekių failai serverio diske, už wwwroot ribų. Kelias imamas iš nustatymo Storage:ReceiptsPath.
/// Failo vardą visada sugalvoja serveris, todėl naudotojo įvestis į kelią nepatenka.
/// </summary>
public sealed class LocalReceiptStorage(IOptions<StorageOptions> options) : IReceiptStorage
{
    private readonly string _root = options.Value.ReceiptsPath;

    public async Task SaveAsync(string storedName, Stream content, CancellationToken ct = default)
    {
        Directory.CreateDirectory(_root);
        var path = PathFor(storedName);

        // CreateNew: jei failas tokiu vardu jau yra – klaida, svetimas failas neliečiamas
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
            // Nutrūkus įrašymui neturi likti pusinio failo be duomenų bazės įrašo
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

    /// <summary>Kelias sudaromas tik iš nustatymo ir serverio vardo; „../“ ir pan. atmetami (apsauga nuo kelio apėjimo, path traversal).</summary>
    private string PathFor(string storedName)
    {
        var name = Path.GetFileName(storedName);
        if (name.Length == 0 || name != storedName)
        {
            throw new ArgumentException("Neleistinas failo vardas.", nameof(storedName));
        }

        return Path.Combine(_root, name);
    }
}
