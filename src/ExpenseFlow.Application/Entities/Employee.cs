namespace ExpenseFlow.Application.Entities;

/// <summary>Darbuotojas; jo vadovas – kitas tos pačios lentelės įrašas (ManagerId).</summary>
public class Employee : AuditableEntity
{
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Position { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public string Iban { get; set; } = string.Empty;

    public DateOnly HireDate { get; set; }

    public bool IsActive { get; set; } = true;

    // null – vadovo neturi (direktorius)
    public int? ManagerId { get; set; }
    public Employee? Manager { get; set; }

    /// <summary>Susietos prisijungimo paskyros Id. Susieja administratorius.</summary>
    public string? IdentityUserId { get; set; }

    public string FullName => $"{FirstName} {LastName}";
}
