namespace ExpenseFlow.Application.Common;

/// <summary>
/// Names of audit actions in one place, so that a typing mistake cannot create a "new" action.
/// Stored in English; the website shows them in the reader's language (web/src/features/audit/auditActions.ts).
/// </summary>
public static class AuditActions
{
    public const string ExpenseCreated = "Expense created";
    public const string ExpenseUpdated = "Expense changed";
    public const string ExpenseDeleted = "Expense deleted";
    public const string ExpenseApproved = "Expense approved";
    public const string ExpenseRejected = "Expense rejected";
    public const string ExpenseSentBack = "Expense sent back";
    public const string QuestionAsked = "Question asked";
    public const string QuestionAnswered = "Question answered";
    public const string ExpensePaid = "Expense paid";
    public const string VendorAdded = "Vendor added by VAT number";
    public const string CompanyChanged = "Company data changed";
    public const string SystemSetUp = "System set up";
    public const string PeopleImported = "People added from a list";
    public const string PersonInvited = "Person invited";
    public const string RolesChanged = "Roles changed";
    public const string AccountLinked = "Account linked to an employee";
    public const string CompanyAccountLinked = "Company account connected";
    public const string IbanChanged = "IBAN changed";
    public const string PasswordChanged = "Password changed";
    public const string PasswordResetStarted = "Password reset started";
    public const string ReceiptAdded = "Document added";
    public const string ReceiptDeleted = "Document removed";
}
