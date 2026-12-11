namespace ExpenseFlow.Application.Entities;

/// <summary>
/// Vadovo sprendimas dėl išlaidos. Kuriamas tik Expense.Approve / Reject, todėl visada atitinka būsenos pakeitimą.
/// Nekeičiamas – tai istorija.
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
