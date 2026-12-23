namespace ExpenseFlow.Application.Enums;

/// <summary>
/// Warnings do not block an action, a person decides. The server returns a code, and the website chooses the text.
/// </summary>
public enum WarningCode
{
    BudgetExceeded = 0,       // approved and paid expenses are over the budget of the project
    PossibleDuplicate = 1,    // a similar expense has already been submitted
    CashReceiptOverLimit = 2, // a till receipt is over the limit, for the manager and the accountant
    InvoiceRecommended = 3,   // for the employee: "Ask for an invoice"
}
