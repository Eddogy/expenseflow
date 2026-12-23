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
    DateTime WaitingSince,
    bool Reminded, // the author has asked to hurry
    bool WaitsForAnswer, // the manager has asked something, so the author has the turn
    string? Answer, // the last answer of this wait
    byte[] RowVersion);

/// <summary>A question to the author; the expense is not rejected.</summary>
public sealed record AskRequest(
    [Required(ErrorMessage = "Write the question.")]
    [StringLength(300, MinimumLength = 5, ErrorMessage = "The question must be 5 to 300 characters long.")] string Text,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);

/// <summary>The author's answer.</summary>
public sealed record AnswerRequest(
    [Required(ErrorMessage = "Write the answer.")]
    [StringLength(300, MinimumLength = 2, ErrorMessage = "The answer must be 2 to 300 characters long.")] string Text);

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
    string? LastRefusal, // why the bank refused it the last time
    byte[] RowVersion);

/// <summary>Expenses to pay together: the number of each and the version the accountant saw.</summary>
public sealed record StartPaymentRequest(
    PaymentChannel Channel,
    [Required(ErrorMessage = "Select at least one expense.")]
    [MinLength(1, ErrorMessage = "Select at least one expense.")]
    [MaxLength(50, ErrorMessage = "At most 50 expenses can be paid at once.")] IReadOnlyList<PaymentOrderItem> Items);

public sealed record PaymentOrderItem(
    int ExpenseId,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);

/// <summary>The ways this person can pay, and the orders that are not finished yet.</summary>
public sealed record PaymentDesk(bool CanPayThroughBank, bool CanPayWithFile, IReadOnlyList<PaymentOrderDto> OpenOrders);

/// <summary>
/// One payment order. ConfirmUrl is the page of the bank where it is confirmed, only for the person who started it.
/// Contact says whether the bank answered when it was asked just now.
/// </summary>
public sealed record PaymentOrderDto(
    int Id,
    string Number,
    PaymentChannel Channel,
    PaymentOrderStatus Status,
    DateTime RequestedAt,
    DateTime? FinishedAt,
    string RequestedByName,
    decimal Total,
    decimal PaidTotal,
    string? ConfirmUrl,
    bool CanDecide,
    BankContact Contact,
    IReadOnlyList<PaymentOrderLine> Lines);

/// <summary>Reference is the payment number once it is paid, Reason is why the bank refused it.</summary>
public sealed record PaymentOrderLine(
    int ExpenseId,
    string EmployeeName,
    string Iban,
    string VendorName,
    decimal Amount,
    BankTransferStatus Status,
    string? Reference,
    string? Reason);

/// <summary>Marking an expense as paid by hand.</summary>
public sealed record PaymentRequest(
    [Required(ErrorMessage = "Enter the payment number.")]
    [RegularExpression(RegexPatterns.PaymentReference, ErrorMessage = "Payment no.: 3–50 capital letters, digits, \"-\" or \"/\".")] string PaymentReference,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);
