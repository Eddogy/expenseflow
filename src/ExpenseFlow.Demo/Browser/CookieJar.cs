using Microsoft.Net.Http.Headers;

namespace ExpenseFlow.Demo.Browser;

/// <summary>
/// Keeps the cookies of one server. A browser does not accept cookies from answers that were made inside it,
/// so this does what the browser would have done.
/// </summary>
public sealed class CookieJar
{
    private readonly Dictionary<string, string> _cookies = [];

    public string Header => string.Join("; ", _cookies.Select(c => $"{c.Key}={c.Value}"));

    public string? Value(string name) => _cookies.TryGetValue(name, out var value) ? Uri.UnescapeDataString(value) : null;

    public void Remember(IEnumerable<string?> setCookieHeaders, DateTimeOffset now)
    {
        foreach (var header in setCookieHeaders)
        {
            if (!SetCookieHeaderValue.TryParse(header, out var cookie))
            {
                continue;
            }

            if (cookie.Expires <= now || cookie.MaxAge <= TimeSpan.Zero)
            {
                _cookies.Remove(cookie.Name.ToString()); // this is how a server deletes a cookie
            }
            else
            {
                _cookies[cookie.Name.ToString()] = cookie.Value.ToString();
            }
        }
    }
}
