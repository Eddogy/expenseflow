using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

public sealed record LoginRequest(
    [Required(ErrorMessage = "Enter an email address.")]
    [EmailAddress(ErrorMessage = "This email address is not valid.")] string Email,
    [Required(ErrorMessage = "Enter a password.")] string Password);

/// <summary>For the app: an access token (15 minutes) and a refresh token (14 days). ExpiresIn is the life of the access token in seconds.</summary>
public sealed record TokenResponse(string AccessToken, int ExpiresIn, string RefreshToken);

/// <summary>A request to refresh or revoke: the app sends the refresh token it has.</summary>
public sealed record RefreshRequest([Required(ErrorMessage = "The refresh token is missing.")] string RefreshToken);

/// <summary>From the app after signing in with the company account: the code from the link and the secret the app has kept to itself.</summary>
public sealed record CompanyTokenRequest(
    [Required, StringLength(128)] string Code,
    [Required, StringLength(128)] string Secret);

/// <summary>The signed-in user. IsPending: the account is not linked with an employee yet or has no role (waits for the administrator).
/// HasPassword: false for people who sign in only with the company account.</summary>
public sealed record MeDto(
    string UserId,
    string Email,
    IReadOnlyList<string> Roles,
    int? EmployeeId,
    string? DisplayName,
    bool IsPending,
    bool HasPassword);

// Only the form of the website checks the repeated password; the password rules are checked by Identity.
public sealed record RegisterRequest(
    [Required(ErrorMessage = "Enter an email address.")]
    [RegularExpression(RegexPatterns.Email, ErrorMessage = "This email address is not valid.")]
    [StringLength(100, ErrorMessage = "The email can be up to 100 characters long.")] string Email,
    [Required(ErrorMessage = "Enter a password.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "The password must be 8 to 100 characters long.")] string Password);

public sealed record ChangePasswordRequest(
    [Required(ErrorMessage = "Enter your current password.")] string CurrentPassword,
    [Required(ErrorMessage = "Enter a new password.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "The password must be 8 to 100 characters long.")] string NewPassword);

/// <summary>What the administrator's website turns into a link. Shown once, never stored.</summary>
public sealed record PasswordResetLink(string UserId, string Token);

public sealed record ResetPasswordRequest(
    [Required(ErrorMessage = "The link is not valid.")] string UserId,
    [Required(ErrorMessage = "The link is not valid.")] string Token,
    [Required(ErrorMessage = "Enter a new password.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "The password must be 8 to 100 characters long.")] string NewPassword);

/// <summary>An account in the administrator's list. HasJoined: false until an invited person creates a password. IsLockedOut: locked after too many wrong passwords.</summary>
public sealed record AdminUserDto(
    string Id,
    string Email,
    IReadOnlyList<string> Roles,
    int? EmployeeId,
    string? EmployeeName,
    bool HasJoined,
    bool IsLockedOut);

public sealed record SetRolesRequest([Required(ErrorMessage = "Choose the roles.")] IReadOnlyList<string> Roles);

public sealed record LinkEmployeeRequest([Range(1, int.MaxValue, ErrorMessage = "Choose an employee.")] int EmployeeId);
