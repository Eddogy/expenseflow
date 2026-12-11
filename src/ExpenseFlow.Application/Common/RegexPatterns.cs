namespace ExpenseFlow.Application.Common;

/// <summary>
/// Tos pačios išraiškos kaip svetainėje (web/src/lib/patterns.ts); serveryje – galutinė patikra.
/// [0-9] vietoj \d: .NET \d priima ir kitų raštų skaitmenis. \z vietoj $: .NET „$“ praleidžia naują eilutę gale.
/// </summary>
public static class RegexPatterns
{
    public const string Phone = @"^\+370[0-9]{8}\z";
    public const string Iban = @"^LT[0-9]{18}\z";
    public const string VatCode = @"^LT[0-9]{9}([0-9]{3})?\z";
    public const string CompanyCode = @"^[0-9]{9}\z";
    // Užsienio (ES) pardavėjams – laisvesni šablonai; Lietuvos kodus tikrina griežtieji
    public const string VatCodeAny = @"^[A-Z]{2}[0-9A-Z]{2,12}\z";
    public const string CompanyCodeAny = @"^[0-9A-Z\-]{2,20}\z";

    // Viena eilutė be valdymo simbolių (\p{C}) – jie sugadintų eksportą
    public const string SingleLineText = @"^[^\p{C}]*\z";

    public const string ProjectCode = @"^PRJ-[0-9]{4}-[0-9]{3}\z";
    public const string ReceiptNumber = @"^[A-Z0-9\-\/]{3,30}\z";
    public const string PaymentReference = @"^[A-Z0-9\-\/]{3,50}\z";
}
