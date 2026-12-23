namespace ExpenseFlow.Application.Contracts;

// Reports: the team report and the monthly report.

/// <summary>A row of the team report: the expenses of one person in one month.
/// It has the counts by status, the amount approved but not paid yet, and the paid amount.
/// TotalAmount is all expenses except the rejected ones.</summary>
public sealed record DepartmentSummaryRow(
    int EmployeeId,
    string EmployeeName,
    int Month,
    int SubmittedCount,
    int ApprovedCount,
    int PaidCount,
    int RejectedCount,
    decimal TotalAmount,
    decimal ApprovedAmount,
    decimal PaidAmount);

public sealed record DepartmentSummaryDto(
    int Year,
    IReadOnlyList<DepartmentSummaryRow> Rows,
    decimal TotalAmount,
    decimal ApprovedAmount,
    decimal PaidAmount);

/// <summary>A row of the monthly report. DeductibleVat is reclaimable VAT: only from a VAT invoice, 50% for client entertainment.</summary>
public sealed record MonthlyReportRow(
    int ExpenseId,
    DateOnly ExpenseDate,
    int EmployeeId,
    string EmployeeName,
    string Department,
    string VendorName,
    string VendorVatCode,
    string ProjectCode,
    ExpenseCategory Category,
    DocumentType DocumentType,
    decimal Amount,
    int VatRate,
    decimal VatAmount,
    decimal DeductibleVat,
    ExpenseStatus Status,
    string? PaymentReference);

/// <summary>An employee's row in the monthly summary.</summary>
public sealed record MonthlyEmployeeSummary(
    int EmployeeId,
    string EmployeeName,
    int ExpenseCount,
    decimal Amount,
    decimal VatAmount,
    decimal DeductibleVat);

/// <summary>The monthly summary: the totals of a department and its employees.</summary>
public sealed record MonthlyDepartmentSummary(
    string Department,
    IReadOnlyList<MonthlyEmployeeSummary> Employees,
    int ExpenseCount,
    decimal Amount,
    decimal VatAmount,
    decimal DeductibleVat);

public sealed record MonthlyReportDto(
    int Year,
    int Month,
    IReadOnlyList<MonthlyReportRow> Rows,
    IReadOnlyList<MonthlyDepartmentSummary> Departments,
    decimal TotalAmount,
    decimal TotalVat,
    decimal TotalDeductibleVat,
    DateTime GeneratedAt);

