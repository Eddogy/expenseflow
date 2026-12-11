namespace ExpenseFlow.Infrastructure.Seed;

// Failo db/seed_data.json struktūra. Laukų pavadinimai sutampa su JSON (didžiosios raidės pradžioje).
// Neprivalomi laukai (JSON jų gali nebūti, tada reikšmė null): išlaidos VatRate, DocumentType, Participants, UpdatedAt.

public sealed class SeedData
{
    public List<SeedEmployee> Employees { get; set; } = [];
    public List<SeedVendor> Vendors { get; set; } = [];
    public List<SeedProject> Projects { get; set; } = [];
    public List<SeedExpense> Expenses { get; set; } = [];
    public List<SeedReceipt> Receipts { get; set; } = [];
    public List<SeedApproval> Approvals { get; set; } = [];
}

public sealed record SeedEmployee(
    int Id, string FirstName, string LastName, string Email, string Phone, string Position,
    string Department, string Iban, DateOnly HireDate, bool IsActive, int? ManagerId);

public sealed record SeedVendor(int Id, string Name, string VatCode, string CompanyCode, string City, int Category, bool IsActive);

public sealed record SeedProject(
    int Id, string Code, string Name, string ClientName, decimal BudgetLimit,
    DateOnly StartDate, DateOnly? EndDate, bool IsActive, int ManagerId);

// Jei VatRate ar DocumentType JSON nenurodyti, parenkami pagal numatytąsias taisykles (tarifas pagal kategoriją,
// dokumentas pagal sumą: iki 100 € – kasos kvitas).
public sealed record SeedExpense(
    int Id, int EmployeeId, int VendorId, int ProjectId, DateOnly ExpenseDate, decimal Amount, decimal VatAmount,
    int Category, string Description, string ReceiptNumber, int Status, DateTime CreatedAt,
    DateTime? PaidAt, string? PaymentReference,
    int? VatRate = null, int? DocumentType = null, string? Participants = null, DateTime? UpdatedAt = null);

public sealed record SeedReceipt(
    int Id, int ExpenseId, string FileName, string FilePath, string ContentType, long FileSize, DateTime UploadedAt,
    decimal? RecognizedAmount, DateOnly? RecognizedDate, string? RecognizedVendor, int RecognitionStatus);

public sealed record SeedApproval(int Id, int ExpenseId, int ApproverId, int Decision, string? Comment, DateTime DecidedAt);
