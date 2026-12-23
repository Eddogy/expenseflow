namespace ExpenseFlow.Application.Common;

/// <summary>
/// Those who may not see a whole IBAN see only the country code and the last 4 digits. The full IBAN is visible to the
/// employee, the accountant and the administrator.
/// </summary>
public static class IbanMask
{
    public static string Mask(string iban)
    {
        if (iban.Length == 0)
        {
            return ""; // there is no account yet, and the page has to say so
        }

        if (iban.Length < 8)
        {
            return "••••";
        }

        return $"{iban[..2]}•• •••• •••• •••• {iban[^4..]}";
    }
}
