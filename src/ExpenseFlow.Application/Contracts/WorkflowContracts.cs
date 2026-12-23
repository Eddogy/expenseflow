using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

// Data sent and received for approval and payment.

/// <summary>A row of the approval queue with warnings. RowVersion lets the manager approve several expenses
/// at once and makes sure that exactly the version seen in the queue is approved.</summary>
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

/// <summary>Approval: the comment is optional. RowVersion is the version the manager saw (409 if somebody has changed the expense).</summary>
public sealed record ApproveRequest(
    [StringLength(300, ErrorMessage = "The comment can be up to 300 characters long.")] string? Comment,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);

/// <summary>Rejection: the comment is REQUIRED (the employee must know what to correct).</summary>
public sealed record RejectRequest(
    [Required(ErrorMessage = "Give the reason for rejecting.")]
    [StringLength(300, MinimumLength = 5, ErrorMessage = "The reason must be 5 to 300 characters long.")] string Comment,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);

/// <summary>An approved expense waiting for payment. It has the IBAN, because the accountant needs it for the transfer.</summary>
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

/// <summary>Paying several expenses through the bank: the number of each and the version the accountant saw.</summary>
public sealed record BatchPaymentRequest(
    [Required(ErrorMessage = "Select at least one expense.")]
    [MinLength(1, ErrorMessage = "Select at least one expense.")]
    [MaxLength(50, ErrorMessage = "At most 50 expenses can be paid at once.")] IReadOnlyList<BatchPaymentItem> Items);

public sealed record BatchPaymentItem(
    int ExpenseId,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);

/// <summary>
/// The result of a batch: how many were paid and the total, and for each expense the bank's number OR the reason it failed.
/// One failed expense does not stop the others (as in a bank: only the wrong transfer is refused).
/// </summary>
public sealed record BatchPaymentResult(int PaidCount, int FailedCount, decimal PaidAmount, IReadOnlyList<BatchPaymentLine> Lines);

public sealed record BatchPaymentLine(int ExpenseId, bool Paid, string? PaymentReference, string? Error);

public sealed record PaymentRequest(
    [Required(ErrorMessage = "Enter the payment number.")]
    [RegularExpression(RegexPatterns.PaymentReference, ErrorMessage = "Payment no.: 3–50 capital letters, digits, \"-\" or \"/\".")] string PaymentReference,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);
