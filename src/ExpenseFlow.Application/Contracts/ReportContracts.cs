namespace ExpenseFlow.Application.Contracts;

// Ataskaitos: skyriaus suvestinė (P10) ir mėnesio ataskaita (P15).

/// <summary>Skyriaus suvestinės (P10) eilutė – vieno pavaldinio vieno mėnesio išlaidos:
/// kiekiai pagal būsenas, patvirtinta, bet dar neapmokėta, ir apmokėta suma.
/// TotalAmount – visų išlaidų, išskyrus atmestas.</summary>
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

/// <summary>Mėnesio ataskaitos eilutė. DeductibleVat – atskaitomas PVM (R14: tik PVM sąskaitai faktūrai; R15: reprezentacijai 50 %).</summary>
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

/// <summary>Mėnesio suvestinės darbuotojo eilutė.</summary>
public sealed record MonthlyEmployeeSummary(
    int EmployeeId,
    string EmployeeName,
    int ExpenseCount,
    decimal Amount,
    decimal VatAmount,
    decimal DeductibleVat);

/// <summary>Mėnesio suvestinė pagal skyrius ir darbuotojus: skyriaus sumos ir jo darbuotojai.</summary>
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

