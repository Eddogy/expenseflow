namespace ExpenseFlow.Application.Common;

// Verslo klaidos. API sluoksnis kiekvieną paverčia atitinkamu HTTP kodu.

/// <summary>Pažeista verslo taisyklė arba bloga lauko reikšmė (400). Field – laukas, prie kurio svetainė parodo klaidą.</summary>
public class BusinessRuleException(string message, string? field = null) : Exception(message)
{
    public string? Field { get; } = field;
}

/// <summary>Konfliktas su esamais duomenimis, pvz., dublikatas (409).</summary>
public sealed class ConflictException(string message) : Exception(message);

/// <summary>
/// Įrašo nėra arba naudotojas neturi teisės jo matyti (404). Tas pats atsakymas, kad nebūtų galima
/// spėlioti numerių ir sužinoti, kokie svetimi įrašai egzistuoja.
/// </summary>
public sealed class NotFoundException(string message = "Įrašas nerastas.") : Exception(message);

/// <summary>Naudotojas prisijungęs, bet veiksmas jam draudžiamas (403).</summary>
public sealed class ForbiddenException(string message) : Exception(message);

/// <summary>Neteisingas el. paštas ar slaptažodis arba pasibaigusi sesija (401).</summary>
public sealed class AuthenticationFailedException(string message) : Exception(message);
