using System.Runtime.InteropServices.JavaScript;
using System.Text.Json;
using ExpenseFlow.Demo.Services;

namespace ExpenseFlow.Demo.Browser;

/// <summary>What the website may call. It hands over the requests that would otherwise go to a server.</summary>
public static partial class Bridge
{
    private const string BankFolder = "bank";

    private static readonly CookieJar ApiCookies = new();
    private static readonly CookieJar BankCookies = new();
    private static Uri _website = null!;
    private static DemoServers _servers = null!;

    /// <summary>Starts everything. Returns the password of the sample people and the day the demonstration lives on.</summary>
    /// <param name="website">Where the website is, with "/" at the end: https://example.com/expenseflow/</param>
    /// <param name="isPhone">The phone app asks, and not the website.</param>
    [JSExport]
    internal static async Task<string> StartAsync(string website, bool isPhone)
    {
        _website = new Uri(website);
        using var http = new HttpClient { BaseAddress = _website };
        var samples = JsonSerializer.Deserialize<SampleFiles>(await http.GetStringAsync("samples/list.json"), JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException("The list of sample documents is empty.");
        _servers = new DemoServers(_website, samples);
        await _servers.StartAsync();
        if (isPhone)
        {
            _servers.Clock.GoOnToToday();
        }

        return JsonSerializer.Serialize(new { password = _servers.Password, today = samples.MadeOn });
    }

    /// <param name="answer">An empty object; it gets status, headers (JSON) and body.</param>
    [JSExport]
    internal static async Task AnswerAsync(
        string method, string url, string headers, [JSMarshalAs<JSType.Array<JSType.Number>>] byte[] body, JSObject answer)
    {
        var address = new Uri(url);
        var folder = _website.AbsolutePath.TrimEnd('/');
        var path = address.AbsolutePath[folder.Length..];
        var isBank = path.StartsWith($"/{BankFolder}/", StringComparison.Ordinal);
        if (isBank)
        {
            folder += $"/{BankFolder}";
            path = path[(BankFolder.Length + 1)..];
        }

        var cookies = isBank ? BankCookies : ApiCookies;
        var sent = JsonSerializer.Deserialize<Dictionary<string, string>>(headers) ?? [];
        sent["Cookie"] = cookies.Header;
        if (cookies.Value("XSRF-TOKEN") is { } token)
        {
            sent["X-XSRF-TOKEN"] = token; // the website reads it from a cookie, which a browser does not give it here
        }

        var result = await (isBank ? _servers.Bank : _servers.Api)
            .AnswerAsync(new MemoryRequest(method, folder, Uri.UnescapeDataString(path), address.Query, sent, body));
        cookies.Remember(result.Headers.SetCookie, _servers.Clock.GetUtcNow());

        // The page of the bank opens in a frame here; a real bank forbids that, and rightly so
        string[] notNeeded = ["Set-Cookie", "X-Frame-Options", "Content-Security-Policy", "Strict-Transport-Security"];
        answer.SetProperty("status", result.Status);
        answer.SetProperty("headers", JsonSerializer.Serialize(result.Headers
            .Where(h => !notNeeded.Contains(h.Key, StringComparer.OrdinalIgnoreCase))
            .ToDictionary(h => h.Key, h => h.Value.ToString())));
        answer.SetProperty("body", result.Body);
    }
}
