using System.ComponentModel.DataAnnotations;
using ExpenseFlow.Application.Validation;

namespace ExpenseFlow.Application.Contracts;

/// <summary>A row of "My expenses". The description, document no. and Ids are there for searching and filtering on the website.</summary>
public sealed record ExpenseListItem(
    int Id,
    DateOnly ExpenseDate,
    int? VendorId, // none for a per diem
    string VendorName, // for a per diem – the country
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    ExpenseCategory Category,
    decimal Amount,
    decimal VatAmount,
    ExpenseStatus Status,
    int ReceiptCount,
    string Description,
    string ReceiptNumber,
    bool WaitsForAnswer);

/// <summary>A page of the list: rows and the total number (so that the website can draw the page numbers).</summary>
public sealed record ExpensePage(IReadOnlyList<ExpenseListItem> Items, int TotalCount, int Page, int PageSize);

/// <summary>Filters of the list. An empty (null) filter means "no limit".</summary>
public sealed record ExpenseFilter(ExpenseStatus? Status, int? ProjectId, DateOnly? From, DateOnly? To, int Page = 1, int PageSize = 50, string? Search = null);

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

/// <summary>A question, an answer or a reminder in the history of an expense.</summary>
public sealed record MessageDto(int Id, string AuthorName, MessageKind Kind, string Text, DateTime SentAt);

/// <summary>
/// What the signed-in user may do with this expense. The website shows only the allowed buttons, but that is
/// only a convenience: the server still checks every action.
/// </summary>
public sealed record ExpensePermissions(bool CanEdit, bool CanDelete, bool CanApprove, bool CanAnswer, bool CanRemind, bool CanPay, bool CanSendBack, bool CanViewReceipts);

/// <summary>One expense with all its details.</summary>
public sealed record ExpenseDetailsDto(
    int Id,
    int EmployeeId,
    string EmployeeName,
    int? VendorId,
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
    bool BuyerNamed,
    bool CompanyCard, // paid with the bank card of the company: nothing is paid back to the employee
    PerDiemDto? Trip, // the calculation, when the expense is a per diem
    ExpenseStatus Status,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? PaidAt,
    string? PaymentReference,
    string? PaidByName,
    IReadOnlyList<ReceiptDto> Receipts,
    IReadOnlyList<ApprovalDto> Approvals,
    IReadOnlyList<MessageDto> Messages,
    bool WaitsForAnswer,
    DateTime SubmittedAt, // the last time it was handed to the manager
    DateTime? RemindedAt,
    int? OpenPaymentOrderId, // for the accountant: the order it is being paid with right now
    byte[] RowVersion,
    ExpensePermissions Permissions);

/// <summary>
/// A new or corrected expense: what a person fills in. [Range], [Required] and the like are only a QUICK check,
/// so that a mistake is shown at once. The final check is always in the service and the Expense class, because the checks of
/// a browser can be bypassed. VatAmount = null means "calculate VAT from the rate".
/// </summary>
public sealed record ExpenseRequest(
    [Range(1, int.MaxValue, ErrorMessage = "Choose a vendor.")] int VendorId,
    [Range(1, int.MaxValue, ErrorMessage = "Choose a project.")] int ProjectId,
    [NotInFuture] DateOnly ExpenseDate,
    [Range(0.01, 100000, ErrorMessage = "The amount must be between €0.01 and €100,000.")] decimal Amount,
    [Range(0, 21, ErrorMessage = "This VAT rate is not allowed.")] int VatRate,
    [Range(0.0, 100000.0, ErrorMessage = "The VAT amount cannot be negative.")] decimal? VatAmount,
    ExpenseCategory Category,
    DocumentType DocumentType,
    [Required(ErrorMessage = "Enter a description.")]
    [StringLength(300, MinimumLength = 5, ErrorMessage = "The description must be 5 to 300 characters long.")] string Description,
    [StringLength(300, ErrorMessage = "Participants and purpose can be up to 300 characters long.")] string? Participants,
    [Required(ErrorMessage = "Enter the document number.")]
    [RegularExpression(RegexPatterns.ReceiptNumber, ErrorMessage = "Document no.: 3–30 capital letters, digits, \"-\" or \"/\".")] string ReceiptNumber,
    bool BuyerNamed = false, // only for fuel receipts: is our company printed on it
    bool CompanyCard = false) // paid with the bank card of the company
{
    /// <summary>Turns it into the package the entity uses (the same fields without annotations).</summary>
    public ExpenseDetails ToDetails() => new(
        VendorId, ProjectId, ExpenseDate, Amount, VatRate, VatAmount,
        Category, DocumentType, Description, Participants, ReceiptNumber, BuyerNamed, CompanyCard);
}

/// <summary>A warning for the manager or the accountant: it does not block the action, a person decides. The code lets the website choose a badge.</summary>
public sealed record WarningDto(WarningCode Code, string Message);

/// <summary>
/// Filters of "All expenses". An empty (null) filter means "no limit". Sort: date_desc, date_asc, amount_desc,
/// amount_asc, employee, employee_desc. PageSize is at most 1000.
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

/// <summary>One row of "All expenses": data from four tables (expenses, employees, vendors, projects).</summary>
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
    int? VendorId,
    string VendorName,
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    string ReceiptNumber,
    int ReceiptCount);

/// <summary>A page of the list: rows and the total number (so that the website can draw the page numbers).</summary>
public sealed record AllExpensesPage(IReadOnlyList<AllExpenseRow> Items, int TotalCount, int Page, int PageSize);

/// <summary>An uploaded document (without ASP.NET types, the controller converts them).</summary>
public sealed record ReceiptUpload(
    string FileName,
    long Length,
    Stream Content,
    decimal? RecognizedAmount,
    DateOnly? RecognizedDate,
    string? RecognizedVendor,
    RecognitionStatus RecognitionStatus);

/// <summary>A file to download.</summary>
public sealed record FileDownload(Stream Content, string ContentType, string FileName);

/// <summary>
/// Correcting an expense: the new data and the version the person saw when opening the form. If somebody has changed
/// the expense in the meantime, the versions differ and the server answers 409 (nothing is overwritten silently).
/// </summary>
public sealed record UpdateExpenseRequest(
    [Required(ErrorMessage = "The expense data is missing.")] ExpenseRequest Expense,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);
