namespace ExpenseFlow.Application.Entities;

/// <summary>Pardavėjas (įmonė, iš kurios pirkta).</summary>
public class Vendor : AuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string VatCode { get; set; } = string.Empty;
    public string CompanyCode { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;

    // Kategorija, kurią siūlome išlaidos formoje pasirinkus šį pardavėją
    public ExpenseCategory Category { get; set; }

    // Neaktyvus pardavėjas lieka senose išlaidose, bet naujose nebesiūlomas
    public bool IsActive { get; set; } = true;
}
