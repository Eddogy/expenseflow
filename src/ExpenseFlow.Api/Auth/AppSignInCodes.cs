using System.Buffers.Text;
using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace ExpenseFlow.Api.Auth;

/// <summary>
/// The way of a sign-in from the browser of a phone into the app. The browser carries only a code that lives a minute, and
/// it is useless without the secret the app has kept to itself (PKCE), so another app that catches the link gets nothing.
/// Kept in memory: after a restart of the server the person simply presses the button again.
/// </summary>
public sealed class AppSignInCodes(TimeProvider time)
{
    private static readonly TimeSpan Life = TimeSpan.FromMinutes(1);

    private readonly ConcurrentDictionary<string, Waiting> _codes = new();

    /// <param name="userId">Who has signed in.</param>
    /// <param name="challenge">SHA-256 of the app's secret, Base64Url.</param>
    public string Issue(string userId, string challenge)
    {
        var now = time.GetUtcNow();
        foreach (var (old, waiting) in _codes)
        {
            if (waiting.Until < now)
            {
                _codes.TryRemove(old, out _);
            }
        }

        var code = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
        _codes[code] = new Waiting(userId, challenge, now + Life);
        return code;
    }

    /// <summary>Who the code belongs to, or null. A code works once, even if the secret was wrong.</summary>
    public string? Redeem(string code, string secret)
    {
        if (!_codes.TryRemove(code, out var waiting) || waiting.Until < time.GetUtcNow())
        {
            return null;
        }

        var challenge = Base64Url.EncodeToUtf8(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));
        return CryptographicOperations.FixedTimeEquals(challenge, Encoding.UTF8.GetBytes(waiting.Challenge)) ? waiting.UserId : null;
    }

    private sealed record Waiting(string UserId, string Challenge, DateTimeOffset Until);
}
