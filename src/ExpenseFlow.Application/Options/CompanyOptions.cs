namespace ExpenseFlow.Application.Options;

/// <summary>The company as the settings of the server describe it. Used only until an administrator saves its data on the website.</summary>
public sealed class CompanyOptions
{
    public const string Section = "Company";

    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string VatCode { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string Iban { get; set; } = string.Empty;
    public string Bic { get; set; } = string.Empty;
    public string EmailDomain { get; set; } = string.Empty;
    public PerDiemBasis PerDiemBasis { get; set; }
    public int PerDiemPercent { get; set; } = 100;
}
