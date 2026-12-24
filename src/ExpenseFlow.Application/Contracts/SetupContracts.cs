using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

/// <summary>IsNeeded: nobody is in the system yet. EmailDomain: whose emails may register themselves; empty – only invited people get in.
/// CompanySignIn: the name of the service with the company's accounts ("Microsoft"), maybe empty; null – there is none.</summary>
public sealed record SetupStatus(bool IsNeeded, string EmailDomain, string? CompanySignIn);

/// <summary>Without a VAT number only the setup code is checked: not every company is a VAT payer.</summary>
public sealed record SetupLookupRequest(
    [Required(ErrorMessage = "Enter the setup code.")] string SetupCode,
    [StringLength(20, ErrorMessage = "VAT number: two country letters and digits, e.g. LT123456789.")] string? VatCode);

public sealed record FirstPersonRequest(
    [Required(ErrorMessage = "Enter the first name.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "The first name must be 2 to 50 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The first name contains characters that are not allowed.")] string FirstName,
    [Required(ErrorMessage = "Enter the last name.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "The last name must be 2 to 50 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The last name contains characters that are not allowed.")] string LastName,
    [Required(ErrorMessage = "Enter the position.")]
    [StringLength(60, MinimumLength = 2, ErrorMessage = "The position must be 2 to 60 characters long.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "The position contains characters that are not allowed.")] string Position,
    [Required(ErrorMessage = "Enter an email address.")]
    [RegularExpression(RegexPatterns.Email, ErrorMessage = "This email address is not valid.")]
    [StringLength(100, ErrorMessage = "The email can be up to 100 characters long.")] string Email,
    [Required(ErrorMessage = "Enter a password.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "The password must be 8 to 100 characters long.")] string Password);

public sealed record SetupRequest(
    [Required(ErrorMessage = "Enter the setup code.")] string SetupCode,
    [Required] CompanyRequest Company,
    [Required] FirstPersonRequest Person);

public sealed record InvitePeopleRequest([Required, MinLength(1), MaxLength(500)] IReadOnlyList<int> EmployeeIds);

/// <summary>UserId and Token make the link. They are shown once and are in no log.</summary>
public sealed record InvitationDto(int EmployeeId, string Name, string Email, string UserId, string Token);
