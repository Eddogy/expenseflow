namespace ExpenseFlow.Application.Enums;

/// <summary>A company may pay less than the official per diem, but only as the resolution allows.</summary>
public enum PerDiemBasis
{
    Official = 0,
    CollectiveAgreement = 1, // at least 50%, for every trip
    CompanyPolicy = 2, // at least 65%, only for trips of seven days and longer
}
