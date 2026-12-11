namespace ExpenseFlow.Application.Enums;

/// <summary>
/// Įspėjimai veiksmo neblokuoja – sprendžia žmogus. Serveris grąžina kodą, tekstą parenka svetainė.
/// </summary>
public enum WarningCode
{
    BudgetExceeded = 0,       // patvirtintų ir apmokėtų išlaidų suma viršija projekto biudžetą
    PossibleDuplicate = 1,    // panaši išlaida jau pateikta
    CashReceiptOverLimit = 2, // kasos kvitas viršija ribą – vadovui ir buhalteriui
    InvoiceRecommended = 3,   // darbuotojui: „Paprašykite sąskaitos faktūros“
}
