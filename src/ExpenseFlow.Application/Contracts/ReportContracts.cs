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

/// <summary>A row of the monthly report. DeductibleVat comes back to the company, LostVat would have with the right document (VatCalculator).</summary>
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
    decimal LostVat,
    ExpenseStatus Status,
    string? PaymentReference,
    bool CompanyCard);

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

/// <summary>VAT that did not come back because of one vendor's papers: whom to ask for an invoice next time.</summary>
public sealed record LostVatRow(string VendorName, VatLoss Reason, int ExpenseCount, decimal Amount);

public sealed record MonthlyReportDto(
    int Year,
    int Month,
    IReadOnlyList<MonthlyReportRow> Rows,
    IReadOnlyList<MonthlyDepartmentSummary> Departments,
    decimal TotalAmount,
    decimal TotalVat,
    decimal TotalDeductibleVat,
    decimal TotalCompanyCard, // the part of TotalAmount that nobody has to be paid back
    IReadOnlyList<LostVatRow> LostVat,
    decimal TotalLostVat,
    decimal YearLostVat, // from January to the end of this month
    DateTime GeneratedAt);

