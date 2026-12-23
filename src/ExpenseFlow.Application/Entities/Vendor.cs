namespace ExpenseFlow.Application.Entities;

/// <summary>A vendor (the company something was bought from).</summary>
public class Vendor : AuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string VatCode { get; set; } = string.Empty;
    public string CompanyCode { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;

    // The category suggested in the expense form when this vendor is chosen
    public ExpenseCategory Category { get; set; }

    // An inactive vendor stays in old expenses but is not offered in new ones
    public bool IsActive { get; set; } = true;
}
