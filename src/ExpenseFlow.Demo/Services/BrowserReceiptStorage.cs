using System.Collections.Concurrent;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Demo.Services;

/// <summary>
/// Sample documents lie next to the website and are fetched when somebody opens them (a browser cannot draw them).
/// What a visitor uploads stays in memory and goes nowhere.
/// </summary>
public sealed class BrowserReceiptStorage(HttpClient samples, SampleFiles list) : IReceiptStorage
{
    private readonly ConcurrentDictionary<string, byte[]> _uploaded = new();

    public async Task SaveAsync(string storedName, Stream content, CancellationToken ct = default)
    {
        using var copy = new MemoryStream();
        await content.CopyToAsync(copy, ct);
        _uploaded[storedName] = copy.ToArray();
    }

    public async Task<Stream?> OpenReadAsync(string storedName, CancellationToken ct = default)
    {
        if (_uploaded.TryGetValue(storedName, out var uploaded))
        {
            return new MemoryStream(uploaded);
        }

        return list.Files.ContainsKey(storedName) ? new MemoryStream(await samples.GetByteArrayAsync(storedName, ct)) : null;
    }

    public Task DeleteAsync(string storedName, CancellationToken ct = default)
    {
        _uploaded.TryRemove(storedName, out _);
        return Task.CompletedTask;
    }
}
