namespace ExpenseFlow.Application.Entities;

public abstract class Entity
{
    // The database gives the Id
    public int Id { get; protected set; }
}

/// <summary>The system itself writes the time of creation and change (UTC) on saving, so nobody can forget it.</summary>
public abstract class AuditableEntity : Entity
{
    public DateTime CreatedAt { get; set; }

    // null: not changed yet
    public DateTime? UpdatedAt { get; set; }
}
