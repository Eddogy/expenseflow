using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

public sealed record LoginRequest(
    [Required(ErrorMessage = "El. paštas privalomas.")]
    [EmailAddress(ErrorMessage = "Neteisingas el. pašto adresas.")] string Email,
    [Required(ErrorMessage = "Slaptažodis privalomas.")] string Password);

/// <summary>Programėlei: prieigos žetonas (15 min.) ir atnaujinimo žetonas (14 d.). ExpiresIn – prieigos žetono galiojimas sekundėmis.</summary>
public sealed record TokenResponse(string AccessToken, int ExpiresIn, string RefreshToken);

/// <summary>Atnaujinimo ar atšaukimo užklausa: programėlė atsiunčia turimą atnaujinimo žetoną.</summary>
public sealed record RefreshRequest([Required(ErrorMessage = "Trūksta atnaujinimo žetono.")] string RefreshToken);

/// <summary>Prisijungęs naudotojas. IsPending – paskyra dar nesusieta su darbuotoju arba neturi vaidmens (laukia administratoriaus).</summary>
public sealed record MeDto(
    string UserId,
    string Email,
    IReadOnlyList<string> Roles,
    int? EmployeeId,
    string? DisplayName,
    bool IsPending);

// Slaptažodžio pakartojimą tikrina tik svetainės forma; slaptažodžio taisykles tikrina Identity (NF16).
public sealed record RegisterRequest(
    [Required(ErrorMessage = "El. paštas privalomas.")]
    [EmailAddress(ErrorMessage = "Neteisingas el. pašto adresas.")]
    [StringLength(100, ErrorMessage = "El. paštas – iki 100 simbolių.")] string Email,
    [Required(ErrorMessage = "Slaptažodis privalomas.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "Slaptažodis – nuo 8 iki 100 simbolių.")] string Password);

public sealed record ChangePasswordRequest(
    [Required(ErrorMessage = "Įveskite dabartinį slaptažodį.")] string CurrentPassword,
    [Required(ErrorMessage = "Įveskite naują slaptažodį.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "Slaptažodis – nuo 8 iki 100 simbolių.")] string NewPassword);

/// <summary>What the administrator's website turns into a link. Shown once, never stored.</summary>
public sealed record PasswordResetLink(string UserId, string Token);

public sealed record ResetPasswordRequest(
    [Required(ErrorMessage = "Nuoroda netinkama.")] string UserId,
    [Required(ErrorMessage = "Nuoroda netinkama.")] string Token,
    [Required(ErrorMessage = "Įveskite naują slaptažodį.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "Slaptažodis – nuo 8 iki 100 simbolių.")] string NewPassword);

/// <summary>Paskyra administratoriaus sąraše (P17). IsLockedOut – užrakinta po per daug klaidingų slaptažodžių.</summary>
public sealed record AdminUserDto(
    string Id,
    string Email,
    IReadOnlyList<string> Roles,
    int? EmployeeId,
    string? EmployeeName,
    bool IsLockedOut);

public sealed record SetRolesRequest([Required(ErrorMessage = "Nurodykite vaidmenis.")] IReadOnlyList<string> Roles);

public sealed record LinkEmployeeRequest([Range(1, int.MaxValue, ErrorMessage = "Pasirinkite darbuotoją.")] int EmployeeId);
