namespace ExpenseFlow.Application.Entities;

/// <summary>
/// The company that uses the system: its name and account go into payment orders, its codes are what a seller needs for an invoice.
/// One row. Until an administrator saves it, the values come from the settings of the server.
/// </summary>
public sealed class Company
{
    /// <summary>The key is not given by the database, so a second company cannot appear, not even from two requests at once.</summary>
    public const int OnlyId = 1;

    public int Id { get; private set; } = OnlyId;

    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string VatCode { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;

    /// <summary>The account the money leaves from. Without it there is nothing to pay from, so expenses are only marked as paid by hand.</summary>
    public string Iban { get; set; } = string.Empty;

    /// <summary>The code of the company's bank (BIC). Only some banks want it in a payment file, for example SEB.</summary>
    public string Bic { get; set; } = string.Empty;

    /// <summary>People with an email of this domain may create an account themselves. Empty: only invited people get in.</summary>
    public string EmailDomain { get; set; } = string.Empty;

    /// <summary>Whether the company pays less than the official per diem, and on what ground.</summary>
    public PerDiemBasis PerDiemBasis { get; set; }
    public int PerDiemPercent { get; set; } = 100;

    // Two administrators at once: the second one gets a 409 and does not overwrite the account number of the first
    public byte[] RowVersion { get; private set; } = [];

    public PerDiemPolicy PerDiem => new(PerDiemBasis, PerDiemPercent);

    public bool HasAccount => IbanValidator.IsValid(Iban) && Name.Length > 0;

    public static Company From(CompanyOptions o) => new()
    {
        Name = o.Name,
        Code = o.Code,
        VatCode = o.VatCode,
        Address = o.Address,
        Iban = o.Iban,
        Bic = o.Bic,
        EmailDomain = o.EmailDomain,
        PerDiemBasis = o.PerDiemBasis,
        PerDiemPercent = o.PerDiemPercent,
    };
}
