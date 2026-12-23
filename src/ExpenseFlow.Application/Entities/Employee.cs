namespace ExpenseFlow.Application.Entities;

/// <summary>An employee; the manager is another record of the same table (ManagerId).</summary>
public class Employee : AuditableEntity
{
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Position { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;

    /// <summary>May be empty until the first payment.</summary>
    public string Iban { get; set; } = string.Empty;

    /// <summary>Empty: not known, so the dates of expenses are not compared with it.</summary>
    public DateOnly? HireDate { get; set; }

    public bool IsActive { get; set; } = true;

    // null: has no manager (the director)
    public int? ManagerId { get; set; }
    public Employee? Manager { get; set; }

    /// <summary>The Id of the linked account. The administrator links them.</summary>
    public string? IdentityUserId { get; set; }

    public string FullName => $"{FirstName} {LastName}";
}
