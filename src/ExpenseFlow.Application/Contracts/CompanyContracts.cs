using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

/// <summary>The company with its account, for the administrator only. RowVersion is empty until the data is saved for the first time.</summary>
public sealed record CompanyDto(
    string Name,
    string Code,
    string VatCode,
    string Address,
    string Iban,
    string Bic,
    string EmailDomain,
    PerDiemBasis PerDiemBasis,
    int PerDiemPercent,
    byte[] RowVersion);

/// <summary>Only the name is required: a small company may be neither a VAT payer nor pay through a bank file.</summary>
public sealed record CompanyRequest(
    [Required(ErrorMessage = "Enter the name of the company.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "The name must be 2 to 100 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The name contains characters that are not allowed.")] string Name,
    [RegularExpression(RegexPatterns.CompanyCode, ErrorMessage = "Company code: 9 digits.")] string? Code,
    [RegularExpression(RegexPatterns.VatCode, ErrorMessage = "VAT number: LT and 9 or 12 digits.")] string? VatCode,
    [StringLength(150, ErrorMessage = "The address can be up to 150 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The address contains characters that are not allowed.")] string? Address,
    [RegularExpression(RegexPatterns.Iban, ErrorMessage = "IBAN: LT and 18 digits.")] string? Iban,
    [RegularExpression(RegexPatterns.Bic, ErrorMessage = "Bank code (BIC): 8 or 11 letters and digits.")] string? Bic,
    [RegularExpression(RegexPatterns.EmailDomain, ErrorMessage = "Only the part after @, for example company.lt.")] string? EmailDomain,
    PerDiemBasis PerDiemBasis = PerDiemBasis.Official,
    int PerDiemPercent = 100);

public sealed record UpdateCompanyRequest([Required] CompanyRequest Company, byte[]? RowVersion);

/// <summary>What the register of VAT payers says about a number. Found is false also when the register is silent.</summary>
public sealed record CompanyLookupDto(bool Found, string? Name, string? Address);
