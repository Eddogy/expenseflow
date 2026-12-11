using System.ComponentModel.DataAnnotations;
using ExpenseFlow.Application.Validation;

namespace ExpenseFlow.Application.Contracts;

/// <summary>„Mano išlaidų“ sąrašo eilutė. Aprašymas, dokumento Nr. ir Id – kad svetainė galėtų ieškoti ir filtruoti.</summary>
public sealed record ExpenseListItem(
    int Id,
    DateOnly ExpenseDate,
    int VendorId,
    string VendorName,
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    ExpenseCategory Category,
    decimal Amount,
    decimal VatAmount,
    ExpenseStatus Status,
    int ReceiptCount,
    string Description,
    string ReceiptNumber);

/// <summary>Sąrašo puslapis: eilutės + kiek iš viso (kad svetainė nupieštų puslapių numerius).</summary>
public sealed record ExpensePage(IReadOnlyList<ExpenseListItem> Items, int TotalCount, int Page, int PageSize);

/// <summary>Sąrašo filtrai. Tuščias (null) filtras reiškia „be apribojimo“.</summary>
public sealed record ExpenseFilter(ExpenseStatus? Status, int? ProjectId, DateOnly? From, DateOnly? To, int Page = 1, int PageSize = 50);

public sealed record ReceiptDto(
    int Id,
    string FileName,
    string ContentType,
    long FileSize,
    DateTime UploadedAt,
    decimal? RecognizedAmount,
    DateOnly? RecognizedDate,
    string? RecognizedVendor,
    RecognitionStatus RecognitionStatus);

public sealed record ApprovalDto(int Id, string ApproverName, ApprovalDecision Decision, string? Comment, DateTime DecidedAt);

/// <summary>
/// Ką prisijungęs naudotojas gali daryti su šia išlaida. Svetainė pagal tai rodo tik leidžiamus mygtukus, bet tai
/// tik patogumas: tikrąją patikrą kiekvienam veiksmui vis tiek daro serveris.
/// </summary>
public sealed record ExpensePermissions(bool CanEdit, bool CanDelete, bool CanApprove, bool CanPay, bool CanViewReceipts);

/// <summary>Vienos išlaidos peržiūra.</summary>
public sealed record ExpenseDetailsDto(
    int Id,
    int EmployeeId,
    string EmployeeName,
    int VendorId,
    string VendorName,
    string VendorVatCode,
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    DateOnly ExpenseDate,
    decimal Amount,
    int VatRate,
    decimal VatAmount,
    ExpenseCategory Category,
    DocumentType DocumentType,
    string Description,
    string? Participants,
    string ReceiptNumber,
    ExpenseStatus Status,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? PaidAt,
    string? PaymentReference,
    string? PaidByName,
    IReadOnlyList<ReceiptDto> Receipts,
    IReadOnlyList<ApprovalDto> Approvals,
    byte[] RowVersion,
    ExpensePermissions Permissions);

/// <summary>
/// Nauja išlaida (ir vėliau taisoma): ką žmogus užpildo formoje. Anotacijos [Range], [Required] ir pan. – tik GREITA
/// patikra, kad klaida būtų rodoma iškart; galutinę patikrą visada daro servisas ir Expense klasė, nes naršyklės
/// patikrą galima apeiti. VatAmount = null reiškia „apskaičiuok PVM pagal tarifą“.
/// </summary>
public sealed record ExpenseRequest(
    [Range(1, int.MaxValue, ErrorMessage = "Pasirinkite pardavėją.")] int VendorId,
    [Range(1, int.MaxValue, ErrorMessage = "Pasirinkite projektą.")] int ProjectId,
    [NotInFuture] DateOnly ExpenseDate,
    [Range(0.01, 100000, ErrorMessage = "Suma turi būti nuo 0,01 iki 100 000 €.")] decimal Amount,
    [Range(0, 21, ErrorMessage = "Neleistinas PVM tarifas.")] int VatRate,
    [Range(0.0, 100000.0, ErrorMessage = "PVM suma negali būti neigiama.")] decimal? VatAmount,
    ExpenseCategory Category,
    DocumentType DocumentType,
    [Required(ErrorMessage = "Aprašymas privalomas.")]
    [StringLength(300, MinimumLength = 5, ErrorMessage = "Aprašymas – nuo 5 iki 300 simbolių.")] string Description,
    [StringLength(300, ErrorMessage = "Dalyviai ir tikslas – iki 300 simbolių.")] string? Participants,
    [Required(ErrorMessage = "Čekio Nr. privalomas.")]
    [RegularExpression(RegexPatterns.ReceiptNumber, ErrorMessage = "Čekio Nr.: 3–30 didžiųjų raidžių, skaitmenų, „-“ arba „/“.")] string ReceiptNumber)
{
    /// <summary>Paverčia į esybės naudojamą paketą (tie patys laukai be anotacijų).</summary>
    public ExpenseDetails ToDetails() => new(
        VendorId, ProjectId, ExpenseDate, Amount, VatRate, VatAmount,
        Category, DocumentType, Description, Participants, ReceiptNumber);
}

/// <summary>Įspėjimas vadovui ar buhalteriui: netrukdo veiksmui, sprendžia žmogus. Kodas – kad svetainė galėtų pasirinkti žymę.</summary>
public sealed record WarningDto(WarningCode Code, string Message);

/// <summary>
/// „Visų išlaidų“ filtrai. Tuščias (null) filtras reiškia „be apribojimo“. Sort: date_desc, date_asc, amount_desc,
/// amount_asc, employee, employee_desc. PageSize ne daugiau kaip 1000.
/// </summary>
public sealed record AllExpensesFilter(
    ExpenseStatus? Status,
    int? EmployeeId,
    int? ProjectId,
    int? VendorId,
    DateOnly? From,
    DateOnly? To,
    string Sort = "date_desc",
    int Page = 1,
    int PageSize = 50);

/// <summary>Viena „Visų išlaidų“ eilutė: duomenys iš keturių lentelių (išlaidos, darbuotojai, pardavėjai, projektai) vienoje eilutėje.</summary>
public sealed record AllExpenseRow(
    int Id,
    DateOnly ExpenseDate,
    decimal Amount,
    decimal VatAmount,
    ExpenseCategory Category,
    DocumentType DocumentType,
    ExpenseStatus Status,
    string Description,
    int EmployeeId,
    string EmployeeName,
    string Department,
    int VendorId,
    string VendorName,
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    string ReceiptNumber,
    int ReceiptCount);

/// <summary>Sąrašo puslapis: eilutės + kiek iš viso (kad svetainė nupieštų puslapių numerius).</summary>
public sealed record AllExpensesPage(IReadOnlyList<AllExpenseRow> Items, int TotalCount, int Page, int PageSize);

/// <summary>Įkeliamas čekis (be ASP.NET tipų – juos pasiverčia valdiklis).</summary>
public sealed record ReceiptUpload(
    string FileName,
    long Length,
    Stream Content,
    decimal? RecognizedAmount,
    DateOnly? RecognizedDate,
    string? RecognizedVendor,
    RecognitionStatus RecognitionStatus);

/// <summary>Atsisiunčiamas failas.</summary>
public sealed record FileDownload(Stream Content, string ContentType, string FileName);

/// <summary>
/// Išlaidos taisymas: nauji duomenys + įrašo versija, kurią žmogus matė atidaręs formą. Jei tuo tarpu kas nors išlaidą
/// pakeitė, versijos nebesutaps ir serveris atsakys 409 (nieko tyliai neperrašoma).
/// </summary>
public sealed record UpdateExpenseRequest(
    [Required(ErrorMessage = "Trūksta išlaidos duomenų.")] ExpenseRequest Expense,
    [Required(ErrorMessage = "Trūksta įrašo versijos – atnaujinkite puslapį.")] byte[] RowVersion);
