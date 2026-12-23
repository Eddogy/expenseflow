namespace ExpenseFlow.Application.Common;

/// <summary>Audito žurnalo veiksmų pavadinimai vienoje vietoje (kad rašybos klaida nesukurtų „naujo“ veiksmo).</summary>
public static class AuditActions
{
    public const string ExpenseCreated = "Išlaida sukurta";
    public const string ExpenseUpdated = "Išlaida pakeista";
    public const string ExpenseDeleted = "Išlaida ištrinta";
    public const string ExpenseApproved = "Išlaida patvirtinta";
    public const string ExpenseRejected = "Išlaida atmesta";
    public const string ExpensePaid = "Išlaida apmokėta";
    public const string RolesChanged = "Vaidmenys pakeisti";
    public const string AccountLinked = "Paskyra susieta su darbuotoju";
    public const string IbanChanged = "IBAN pakeistas";
    public const string PasswordChanged = "Slaptažodis pakeistas";
    public const string PasswordResetStarted = "Pradėtas slaptažodžio keitimas";
    public const string ReceiptAdded = "Pridėtas dokumentas";
    public const string ReceiptDeleted = "Pašalintas dokumentas";
}
