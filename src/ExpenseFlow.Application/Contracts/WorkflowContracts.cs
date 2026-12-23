using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

// Tvirtinimo ir apmokėjimo DTO.

/// <summary>Tvirtinimo eilės eilutė su įspėjimais vadovui. RowVersion – kad vadovas galėtų patvirtinti kelias išlaidas
/// iš karto (masinis tvirtinimas) ir būtų patvirtinta būtent ta versija, kurią jis matė eilėje (R17).</summary>
public sealed record ApprovalQueueItem(
    int Id,
    DateOnly ExpenseDate,
    int EmployeeId,
    string EmployeeName,
    string VendorName,
    string ProjectCode,
    ExpenseCategory Category,
    decimal Amount,
    int ReceiptCount,
    IReadOnlyList<WarningDto> Warnings,
    byte[] RowVersion);

/// <summary>Patvirtinimas: komentaras neprivalomas. RowVersion – versija, kurią vadovas matė (jei išlaidą tuo metu pakeitė kitas – 409).</summary>
public sealed record ApproveRequest(
    [StringLength(300, ErrorMessage = "Komentaras – iki 300 simbolių.")] string? Comment,
    [Required(ErrorMessage = "Trūksta įrašo versijos – atnaujinkite puslapį.")] byte[] RowVersion);

/// <summary>Atmetimas: komentaras PRIVALOMAS (darbuotojas turi žinoti, ką taisyti).</summary>
public sealed record RejectRequest(
    [Required(ErrorMessage = "Nurodykite atmetimo priežastį.")]
    [StringLength(300, MinimumLength = 5, ErrorMessage = "Atmetimo priežastis – nuo 5 iki 300 simbolių.")] string Comment,
    [Required(ErrorMessage = "Trūksta įrašo versijos – atnaujinkite puslapį.")] byte[] RowVersion);

/// <summary>Patvirtinta išlaida, laukianti apmokėjimo. IBAN rodomas, nes buhalteriui jo reikia pavedimui.</summary>
public sealed record PaymentItem(
    int Id,
    DateOnly ExpenseDate,
    int EmployeeId,
    string EmployeeName,
    string Iban,
    string VendorName,
    string ProjectCode,
    decimal Amount,
    string? ApproverName,
    DateTime? ApprovedAt,
    bool CanPay,
    IReadOnlyList<WarningDto> Warnings,
    DateTime? TransferSentAt, // set while the bank has not answered yet
    byte[] RowVersion);

/// <summary>Kelių išlaidų apmokėjimas per banką: kiekvienai – jos numeris ir versija, kurią buhalteris matė (R17).</summary>
public sealed record BatchPaymentRequest(
    [Required(ErrorMessage = "Pažymėkite bent vieną išlaidą.")]
    [MinLength(1, ErrorMessage = "Pažymėkite bent vieną išlaidą.")]
    [MaxLength(50, ErrorMessage = "Vienu kartu galima apmokėti ne daugiau kaip 50 išlaidų.")] IReadOnlyList<BatchPaymentItem> Items);

public sealed record BatchPaymentItem(
    int ExpenseId,
    [Required(ErrorMessage = "Trūksta įrašo versijos – atnaujinkite puslapį.")] byte[] RowVersion);

/// <summary>
/// Paketo rezultatas: kiek apmokėta ir už kiek, o kiekvienai išlaidai – banko numeris ARBA priežastis, kodėl nepavyko.
/// Viena nepavykusi išlaida kitų nesustabdo (kaip banke: atmetamas tik tas pavedimas, kuriame klaida).
/// </summary>
public sealed record BatchPaymentResult(int PaidCount, int FailedCount, decimal PaidAmount, IReadOnlyList<BatchPaymentLine> Lines);

public sealed record BatchPaymentLine(int ExpenseId, bool Paid, string? PaymentReference, string? Error);

public sealed record PaymentRequest(
    [Required(ErrorMessage = "Mokėjimo Nr. privalomas.")]
    [RegularExpression(RegexPatterns.PaymentReference, ErrorMessage = "Mokėjimo Nr.: 3–50 didžiųjų raidžių, skaitmenų, „-“ arba „/“.")] string PaymentReference,
    [Required(ErrorMessage = "Trūksta įrašo versijos – atnaujinkite puslapį.")] byte[] RowVersion);
