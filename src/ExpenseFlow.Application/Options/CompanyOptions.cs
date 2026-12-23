namespace ExpenseFlow.Application.Options;

/// <summary>The company that pays: its name and account go into every payment order.</summary>
public sealed class CompanyOptions
{
    public const string Section = "Company";

    public string Name { get; set; } = string.Empty;

    // The rest of what must be on an invoice to the company
    public string Code { get; set; } = string.Empty;
    public string VatCode { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;

    /// <summary>The account the money leaves from. Without it there is nothing to pay from, so expenses are only marked as paid by hand.</summary>
    public string Iban { get; set; } = string.Empty;

    /// <summary>The code of the company's bank (BIC). Needed only by banks that want it in a payment file, for example SEB.</summary>
    public string Bic { get; set; } = string.Empty;

    /// <summary>Whether the company pays less than the official per diem, and on what ground.</summary>
    public PerDiemBasis PerDiemBasis { get; set; }
    public int PerDiemPercent { get; set; } = 100;

    public PerDiemPolicy PerDiem => new(PerDiemBasis, PerDiemPercent);

    public bool HasAccount => IbanValidator.IsValid(Iban) && !string.IsNullOrWhiteSpace(Name);
}
