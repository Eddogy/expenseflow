namespace ExpenseFlow.Application.Enums;

/// <summary>
/// Submitted → Approved → Paid, or Submitted → Rejected → (corrected) → Submitted. Changed only by the methods of Expense.
/// </summary>
public enum ExpenseStatus
{
    Submitted = 0,
    Approved = 1,
    Rejected = 2,
    Paid = 3,
}
