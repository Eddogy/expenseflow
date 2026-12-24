namespace ExpenseFlow.Application.Entities;

/// <summary>A project with a budget and a period. Every expense belongs to a project.</summary>
public class Project : AuditableEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ClientName { get; set; } = string.Empty;

    /// <summary>Zero: no limit, so nobody is warned about it.</summary>
    public decimal BudgetLimit { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; } // null: the project has no end date
    public bool IsActive { get; set; } = true;

    public int ManagerId { get; set; }
    public Employee Manager { get; set; } = null!;

    /// <summary>Is the date within the period of the project (there may be no end)?</summary>
    public bool Covers(DateOnly date) => date >= StartDate && (EndDate is null || date <= EndDate);
}
