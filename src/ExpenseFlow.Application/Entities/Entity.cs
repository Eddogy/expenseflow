namespace ExpenseFlow.Application.Entities;

public abstract class Entity
{
    // Id suteikia duomenų bazė
    public int Id { get; protected set; }
}

/// <summary>Sukūrimo ir keitimo laiką (UTC) įrašo pati sistema išsaugant, todėl jo neįmanoma pamiršti.</summary>
public abstract class AuditableEntity : Entity
{
    public DateTime CreatedAt { get; set; }

    // null – įrašas dar nekeistas
    public DateTime? UpdatedAt { get; set; }
}
