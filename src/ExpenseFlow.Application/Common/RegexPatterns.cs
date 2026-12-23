namespace ExpenseFlow.Application.Common;

/// <summary>
/// The same expressions as on the website (web/src/lib/patterns.ts); the server has the last word.
/// [0-9] and not \d: \d in .NET also accepts digits of other scripts. \z and not $: "$" in .NET lets a new line through at the end.
/// </summary>
public static class RegexPatterns
{
    public const string Phone = @"^\+370[0-9]{8}\z";
    public const string Iban = @"^LT[0-9]{18}\z";
    public const string VatCode = @"^LT[0-9]{9}([0-9]{3})?\z";
    public const string CompanyCode = @"^[0-9]{9}\z";
    public const string Bic = @"^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?\z";
    // [EmailAddress] of .NET lets "name@company" through, and such a person would never get the invitation
    public const string Email = @"^[^@\s]+@[^@\s]+\.[^@\s]+\z";
    public const string EmailDomain = @"^([a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,24}\z";
    // Looser patterns for foreign (EU) vendors; Lithuanian codes are checked by the strict ones
    public const string VatCodeAny = @"^[A-Z]{2}[0-9A-Z]{2,12}\z";
    public const string CompanyCodeAny = @"^[0-9A-Z\-]{2,20}\z";

    // One line without control characters (\p{C}): they would break the export
    public const string SingleLineText = @"^[^\p{C}]*\z";

    public const string ProjectCode = @"^PRJ-[0-9]{4}-[0-9]{3}\z";
    public const string ReceiptNumber = @"^[A-Z0-9\-\/]{3,30}\z";
    public const string PaymentReference = @"^[A-Z0-9\-\/]{3,50}\z";
}
