using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

// Data sent and received for vendors, employees and projects.

/// <summary>A vendor as the server returns it (ExpenseCount is how many expenses use it).</summary>
public sealed record VendorDto(
    int Id,
    string Name,
    string VatCode,
    string CompanyCode,
    string City,
    ExpenseCategory Category,
    bool IsActive,
    int ExpenseCount,
    bool? VatRegistered, // null: the register has not been asked
    DateTime? VatCheckedAt);

/// <summary>
/// What the website sends when it creates or changes a vendor. The annotations ([Required] and others) check the form before
/// the service: if they fail, .NET itself answers 400 with the field errors. The stricter rule for Lithuanian codes is in the service.
/// </summary>
public sealed record VendorRequest(
    [Required(ErrorMessage = "Enter a name.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "The name must be 2 to 100 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The name contains characters that are not allowed.")] string Name,
    // Empty for a vendor who is not a VAT payer
    [RegularExpression(RegexPatterns.VatCodeAny, ErrorMessage = "VAT number: two country letters and digits, e.g. LT123456789.")] string VatCode,
    [RegularExpression(RegexPatterns.CompanyCodeAny, ErrorMessage = "Company code: 2–20 digits, capital letters or \"-\".")] string CompanyCode,
    [Required(ErrorMessage = "Enter the city.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "The city must be 2 to 50 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The city contains characters that are not allowed.")] string City,
    ExpenseCategory Category,
    bool IsActive);

/// <summary>An employee as the server returns it (HasAccount: can this person sign in; ExpenseCount: how many expenses they submitted).</summary>
public sealed record EmployeeDto(
    int Id,
    string FirstName,
    string LastName,
    string Email,
    string Phone,
    string Position,
    string Department,
    string Iban,
    DateOnly HireDate,
    bool IsActive,
    int? ManagerId,
    string? ManagerName,
    bool HasAccount,
    int ExpenseCount,
    int ActiveProjectCount);

/// <summary>What the website sends when it creates or changes an employee (annotations check the form, the rules are in the service).</summary>
public sealed record EmployeeRequest(
    [Required(ErrorMessage = "Enter the first name.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "The first name must be 2 to 50 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The first name contains characters that are not allowed.")] string FirstName,
    [Required(ErrorMessage = "Enter the last name.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "The last name must be 2 to 50 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The last name contains characters that are not allowed.")] string LastName,
    [Required(ErrorMessage = "Enter an email address.")]
    [EmailAddress(ErrorMessage = "This email address is not valid.")]
    [StringLength(100, ErrorMessage = "The email can be up to 100 characters long.")] string Email,
    [Required(ErrorMessage = "Enter the phone number.")]
    [RegularExpression(RegexPatterns.Phone, ErrorMessage = "Phone: +370 and 8 digits.")] string Phone,
    [Required(ErrorMessage = "Enter the position.")]
    [StringLength(60, MinimumLength = 2, ErrorMessage = "The position must be 2 to 60 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The position contains characters that are not allowed.")] string Position,
    [Required(ErrorMessage = "Enter the department.")]
    [StringLength(60, MinimumLength = 2, ErrorMessage = "The department must be 2 to 60 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The department contains characters that are not allowed.")] string Department,
    [Required(ErrorMessage = "Enter the IBAN.")]
    [RegularExpression(RegexPatterns.Iban, ErrorMessage = "IBAN: LT and 18 digits.")] string Iban,
    DateOnly HireDate,
    bool IsActive,
    int? ManagerId);

/// <summary>A project as the server returns it. BudgetUsed is the total of approved and paid expenses.</summary>
public sealed record ProjectDto(
    int Id,
    string Code,
    string Name,
    string ClientName,
    decimal BudgetLimit,
    decimal BudgetUsed,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool IsActive,
    int ManagerId,
    string ManagerName,
    int ExpenseCount);

/// <summary>What the website sends when it creates or changes a project (annotations check the form, the rules are in the service).</summary>
public sealed record ProjectRequest(
    [Required(ErrorMessage = "Enter the code.")]
    [RegularExpression(RegexPatterns.ProjectCode, ErrorMessage = "The code must look like PRJ-2026-001.")] string Code,
    [Required(ErrorMessage = "Enter a name.")]
    [StringLength(120, MinimumLength = 3, ErrorMessage = "The name must be 3 to 120 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The name contains characters that are not allowed.")] string Name,
    [Required(ErrorMessage = "Enter the client.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "The client must be 2 to 100 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The client contains characters that are not allowed.")] string ClientName,
    [Range(0.0, 1000000.0, ErrorMessage = "The budget must be between €0 and €1,000,000.")] decimal BudgetLimit,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool IsActive,
    [Range(1, int.MaxValue, ErrorMessage = "Choose the project manager.")] int ManagerId);

/// <summary>A manager who can be responsible for a project: only the data a list needs (no IBAN, email and so on).</summary>
public sealed record ManagerOptionDto(int Id, string FullName, string Position, bool IsActive);

// ---------- Lists for the expense form ----------
// An employee gets only the fields needed for a choice, without budgets and clients.

/// <summary>Category: the one this person chose for the vendor the last time, otherwise the usual one of the vendor.</summary>
public sealed record VendorOption(int Id, string Name, string VatCode, ExpenseCategory Category);

/// <summary>What is known about a VAT number. Existing: our list already has this vendor, so it only has to be chosen.</summary>
public sealed record VendorLookupDto(
    string VatCode, VatRegistration Registration, string? Name, string? City, VendorOption? Existing, bool InactiveVendor);

public sealed record VendorByVatCodeRequest(
    [Required(ErrorMessage = "Enter the VAT number.")]
    [StringLength(20, ErrorMessage = "VAT number: two country letters and digits, e.g. LT123456789.")] string VatCode);

/// <summary>What a seller needs to write an invoice to our company.</summary>
public sealed record CompanyCard(string Name, string Code, string VatCode, string Address);

public sealed record ProjectOption(int Id, string Code, string Name, DateOnly StartDate, DateOnly? EndDate);

/// <summary>A category and its default VAT rate (the form suggests it, a person can change it).</summary>
public sealed record CategoryOption(ExpenseCategory Category, int DefaultVatRate);

/// <summary>Everything the new expense form needs in one call: active vendors and projects, VAT rates.</summary>
public sealed record ExpenseFormLookups(
    IReadOnlyList<VendorOption> Vendors,
    IReadOnlyList<ProjectOption> Projects,
    IReadOnlyList<int> VatRates,
    IReadOnlyList<CategoryOption> Categories,
    CompanyCard Company,
    DateOnly HireDate); // an expense cannot be earlier than the hire date
