namespace ExpenseFlow.Application.Enums;

/// <summary>
/// Warnings do not block an action, a person decides. The server returns a code, and the website chooses the text.
/// </summary>
public enum WarningCode
{
    BudgetExceeded = 0,       // approved and paid expenses are over the budget of the project
    PossibleDuplicate = 1,    // a similar expense has already been submitted
    CashReceiptOverLimit = 2, // a till receipt is over the limit, for the manager and the accountant
    BuyerNotNamed = 3,        // a fuel receipt without our company on it is not accepted as a cost
    VendorNotRegistered = 4,  // the register does not know the VAT number, so its VAT may not come back
    MealsOnTrip = 5,          // a per diem already pays for food, and meals of the same days are submitted too
}
