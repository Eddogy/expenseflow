namespace ExpenseFlow.Application.Entities;

/// <summary>
/// A manager's decision on an expense. Created only by Expense.Approve / Reject, so it always matches a change of status.
/// It never changes, because it is history.
/// </summary>
public class Approval : Entity
{
    public int ExpenseId { get; init; }
    public Expense Expense { get; init; } = null!;
    public int ApproverId { get; init; }
    public Employee Approver { get; init; } = null!;
    public ApprovalDecision Decision { get; init; }
    public string? Comment { get; init; }
    public DateTime DecidedAt { get; init; }
}
