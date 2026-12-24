namespace ExpenseFlow.Application.Entities;

/// <summary>A vendor (the company something was bought from).</summary>
public class Vendor : AuditableEntity
{
    public string Name { get; set; } = string.Empty;

    /// <summary>Empty for a vendor who is not a VAT payer: a farmer at the market, a craftsman.</summary>
    public string VatCode { get; set; } = string.Empty;

    /// <summary>What the register of VAT payers said the last time. Empty: it has not been asked or did not answer.</summary>
    public bool? VatRegistered { get; private set; }
    public DateTime? VatCheckedAt { get; private set; }

    /// <summary>Empty when the vendor was added by its VAT number: the register does not tell it.</summary>
    public string CompanyCode { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;

    // The category suggested in the expense form when this vendor is chosen
    public ExpenseCategory Category { get; set; }

    // An inactive vendor stays in old expenses but is not offered in new ones
    public bool IsActive { get; set; } = true;

    /// <summary>"Unknown" does not wipe out what the register said before.</summary>
    public void RecordVatCheck(VatRegistration registration, DateTime utcNow)
    {
        if (registration != VatRegistration.Unknown)
        {
            VatRegistered = registration == VatRegistration.Registered;
            VatCheckedAt = utcNow;
        }
    }

    public void ForgetVatCheck()
    {
        VatRegistered = null;
        VatCheckedAt = null;
    }
}
