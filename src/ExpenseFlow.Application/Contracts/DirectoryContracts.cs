using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

// Pardavėjų, darbuotojų ir projektų DTO.

/// <summary>Pardavėjas, kurį serveris atiduoda svetainei (ExpenseCount – kiek išlaidų jį naudoja).</summary>
public sealed record VendorDto(
    int Id,
    string Name,
    string VatCode,
    string CompanyCode,
    string City,
    ExpenseCategory Category,
    bool IsActive,
    int ExpenseCount);

/// <summary>
/// Ką svetainė siunčia kurdama ar keisdama pardavėją. Anotacijos ([Required] ir kt.) patikrina formą dar prieš servisą:
/// nepraėjus .NET pats grąžina 400 su laukų klaidomis lietuviškai. Griežtesnė taisyklė pagal šalį (LT kodai) – servise.
/// </summary>
public sealed record VendorRequest(
    [Required(ErrorMessage = "Pavadinimas privalomas.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "Pavadinimas – nuo 2 iki 100 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Pavadinime yra neleistinų (valdymo) simbolių.")] string Name,
    [Required(ErrorMessage = "PVM kodas privalomas.")]
    [RegularExpression(RegexPatterns.VatCodeAny, ErrorMessage = "PVM kodas: dvi šalies raidės ir skaičiai (pvz., LT123456789).")] string VatCode,
    [Required(ErrorMessage = "Įmonės kodas privalomas.")]
    [RegularExpression(RegexPatterns.CompanyCodeAny, ErrorMessage = "Įmonės kodas: 2–20 simbolių (skaičiai, didžiosios raidės, brūkšnys).")] string CompanyCode,
    [Required(ErrorMessage = "Miestas privalomas.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "Miestas – nuo 2 iki 50 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Mieste yra neleistinų (valdymo) simbolių.")] string City,
    ExpenseCategory Category,
    bool IsActive);

/// <summary>Darbuotojas, kurį serveris atiduoda svetainei (HasAccount – ar jis jau turi prisijungimo paskyrą; ExpenseCount – kiek išlaidų pateikęs).</summary>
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
    int ExpenseCount);

/// <summary>Ką svetainė siunčia kurdama ar keisdama darbuotoją (anotacijos tikrina formą, taisyklės – servise).</summary>
public sealed record EmployeeRequest(
    [Required(ErrorMessage = "Vardas privalomas.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "Vardas – nuo 2 iki 50 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Varde yra neleistinų (valdymo) simbolių.")] string FirstName,
    [Required(ErrorMessage = "Pavardė privaloma.")]
    [StringLength(50, MinimumLength = 2, ErrorMessage = "Pavardė – nuo 2 iki 50 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Pavardėje yra neleistinų (valdymo) simbolių.")] string LastName,
    [Required(ErrorMessage = "El. paštas privalomas.")]
    [EmailAddress(ErrorMessage = "Neteisingas el. pašto adresas.")]
    [StringLength(100, ErrorMessage = "El. paštas – iki 100 simbolių.")] string Email,
    [Required(ErrorMessage = "Telefonas privalomas.")]
    [RegularExpression(RegexPatterns.Phone, ErrorMessage = "Telefonas: +370 ir 8 skaitmenys.")] string Phone,
    [Required(ErrorMessage = "Pareigos privalomos.")]
    [StringLength(60, MinimumLength = 2, ErrorMessage = "Pareigos – nuo 2 iki 60 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Pareigose yra neleistinų (valdymo) simbolių.")] string Position,
    [Required(ErrorMessage = "Skyrius privalomas.")]
    [StringLength(60, MinimumLength = 2, ErrorMessage = "Skyrius – nuo 2 iki 60 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Skyriaus pavadinime yra neleistinų (valdymo) simbolių.")] string Department,
    [Required(ErrorMessage = "IBAN privalomas.")]
    [RegularExpression(RegexPatterns.Iban, ErrorMessage = "IBAN: LT ir 18 skaitmenų.")] string Iban,
    DateOnly HireDate,
    bool IsActive,
    int? ManagerId);

/// <summary>Projektas, kurį serveris atiduoda svetainei. BudgetUsed – jau patvirtintų ir apmokėtų išlaidų suma.</summary>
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

/// <summary>Ką svetainė siunčia kurdama ar keisdama projektą (anotacijos tikrina formą, taisyklės – servise).</summary>
public sealed record ProjectRequest(
    [Required(ErrorMessage = "Kodas privalomas.")]
    [RegularExpression(RegexPatterns.ProjectCode, ErrorMessage = "Kodas: PRJ-metai-numeris, pvz., PRJ-2026-001.")] string Code,
    [Required(ErrorMessage = "Pavadinimas privalomas.")]
    [StringLength(120, MinimumLength = 3, ErrorMessage = "Pavadinimas – nuo 3 iki 120 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Pavadinime yra neleistinų (valdymo) simbolių.")] string Name,
    [Required(ErrorMessage = "Klientas privalomas.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "Klientas – nuo 2 iki 100 simbolių.")]
    [RegularExpression(RegexPatterns.SingleLineText, ErrorMessage = "Kliento pavadinime yra neleistinų (valdymo) simbolių.")] string ClientName,
    [Range(0.0, 1000000.0, ErrorMessage = "Biudžetas – nuo 0 iki 1 000 000 €.")] decimal BudgetLimit,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool IsActive,
    [Range(1, int.MaxValue, ErrorMessage = "Pasirinkite atsakingą vadovą.")] int ManagerId);

/// <summary>Atsakingo už projektą vadovo pasirinkimas: tik tiek duomenų, kiek reikia sąrašui (be IBAN, el. pašto ir kt.).</summary>
public sealed record ManagerOptionDto(int Id, string FullName, string Position, bool IsActive);

// ---------- Sąrašai išlaidos formai ----------
// Darbuotojui – tik pasirinkimui reikalingi laukai, be biudžetų ir klientų.

public sealed record VendorOption(int Id, string Name, string VatCode, ExpenseCategory Category);

public sealed record ProjectOption(int Id, string Code, string Name, DateOnly StartDate, DateOnly? EndDate);

/// <summary>Kategorija ir jai numatytasis PVM tarifas (forma jį pasiūlo, žmogus gali pakeisti).</summary>
public sealed record CategoryOption(ExpenseCategory Category, int DefaultVatRate);

/// <summary>Viskas, ko reikia naujos išlaidos formai, vienu kvietimu: aktyvūs pardavėjai ir projektai (R16), PVM tarifai (R13).</summary>
public sealed record ExpenseFormLookups(
    IReadOnlyList<VendorOption> Vendors,
    IReadOnlyList<ProjectOption> Projects,
    IReadOnlyList<int> VatRates,
    IReadOnlyList<CategoryOption> Categories,
    DateOnly HireDate); // išlaida negali būti ankstesnė už įdarbinimo datą
