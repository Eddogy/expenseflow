namespace ExpenseFlow.Application.Entities;

/// <summary>Projektas su biudžetu ir laikotarpiu. Kiekviena išlaida priskiriama projektui.</summary>
public class Project : AuditableEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ClientName { get; set; } = string.Empty;

    public decimal BudgetLimit { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; } // null – projektas neterminuotas
    public bool IsActive { get; set; } = true;

    public int ManagerId { get; set; }
    public Employee Manager { get; set; } = null!;

    /// <summary>Ar data patenka į projekto laikotarpį (pabaiga gali būti nenurodyta).</summary>
    public bool Covers(DateOnly date) => date >= StartDate && (EndDate is null || date <= EndDate);
}
