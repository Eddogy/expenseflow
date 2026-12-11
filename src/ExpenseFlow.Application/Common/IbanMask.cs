namespace ExpenseFlow.Application.Common;

/// <summary>
/// Kas neturi teisės matyti viso IBAN, mato tik šalies kodą ir paskutinius 4 skaitmenis. Pilną IBAN mato pats
/// darbuotojas, buhalteris ir administratorius (NF22).
/// </summary>
public static class IbanMask
{
    public static string Mask(string iban)
    {
        if (string.IsNullOrEmpty(iban) || iban.Length < 8)
        {
            return "••••";
        }

        return $"{iban[..2]}•• •••• •••• •••• {iban[^4..]}";
    }
}
