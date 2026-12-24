using System.Security.Cryptography;
using System.Text;

namespace ExpenseFlow.Api.Services;

/// <summary>
/// Proof that whoever sets the system up also has access to the server: the code is only in its log. Without it the first
/// stranger to open the page would become the administrator. A new one after every start.
/// </summary>
public sealed class SetupCode(ILogger<SetupCode> logger)
{
    /// <summary>No look-alikes (O and 0, I and 1): the code is copied by hand from another screen.</summary>
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly string _code = RandomNumberGenerator.GetString(Alphabet, 8);
    private int _shown;

    /// <summary>Written once and only when the system is empty, so an ordinary log has no secrets in it.</summary>
    public void Show()
    {
        if (Interlocked.Exchange(ref _shown, 1) == 0)
        {
            logger.LogWarning("The system is empty. Open /setup on the website. Setup code: {First}-{Second}", _code[..4], _code[4..]);
        }
    }

    /// <summary>The time of the comparison does not depend on how many letters are right.</summary>
    public bool Matches(string text)
    {
        var typed = string.Concat(text.Where(char.IsLetterOrDigit)).ToUpperInvariant();
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(typed), Encoding.UTF8.GetBytes(_code));
    }
}
