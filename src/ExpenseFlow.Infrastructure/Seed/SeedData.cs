using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Seed.Documents;

namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Contents of db/seed_data.json: one demo company and half a year of its expenses. All companies are made up: their codes
/// have a wrong check digit on purpose, so they can never belong to a real one.
/// </summary>
public sealed class SeedData
{
    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter<SampleLogo>() },
    };

    public required SeedCompany Company { get; init; }
    public List<SeedEmployee> Employees { get; init; } = [];
    public List<SeedVendor> Vendors { get; init; } = [];
    public List<SeedProject> Projects { get; init; } = [];
    public List<SeedExpense> Expenses { get; init; } = [];
    public List<SeedTrip> Trips { get; init; } = [];
    public List<SeedReceipt> Receipts { get; init; } = [];
    public List<SeedApproval> Approvals { get; init; } = [];
    public List<SeedMessage> Messages { get; init; } = [];

    /// <summary>Companies that are not vendors yet, for trying out how a new one is added by its VAT number.</summary>
    public List<SeedRegistryEntry> Registry { get; init; } = [];

    // The file is embedded in the assembly, so it does not have to be found on disk
    public static async Task<SeedData> LoadAsync(CancellationToken ct = default)
    {
        await using var stream = typeof(SeedData).Assembly.GetManifestResourceStream("ExpenseFlow.Seed.seed_data.json")
            ?? throw new InvalidOperationException("Embedded file seed_data.json is missing.");
        return await JsonSerializer.DeserializeAsync<SeedData>(stream, Json, ct)
            ?? throw new InvalidOperationException("seed_data.json is empty.");
    }
}

/// <summary>The company that uses ExpenseFlow; invoices are issued to it.</summary>
public sealed record SeedCompany(string Name, string CompanyCode, string VatCode, string Address)
{
    public SampleParty ToParty() => new(Name, Name, Address, CompanyCode, VatCode);
}

public sealed record SeedEmployee(
    int Id, string FirstName, string LastName, string Email, string Phone, string Position,
    string Department, string Iban, DateOnly HireDate, bool IsActive, int? ManagerId);

// Brand, Logo, Mark, Colour and Address are used only on generated receipts and invoices
public sealed record SeedVendor(
    int Id, string Name, string Brand, SampleLogo Logo, string Address, string VatCode, string CompanyCode,
    string City, ExpenseCategory Category, bool IsActive, string? Mark = null, string Colour = "#17201c")
{
    public SampleParty ToParty() => new(Name, Brand, $"{Address}, {City}", CompanyCode, VatCode, Mark, Colour);
}

public sealed record SeedProject(
    int Id, string Code, string Name, string ClientName, decimal BudgetLimit,
    DateOnly StartDate, DateOnly? EndDate, bool IsActive, int ManagerId);

/// <param name="SoldAt">Local time on the till receipt; invoices have only a date.</param>
/// <param name="VatRate">Left out when it is the default rate of the category.</param>
public sealed record SeedExpense(
    int Id, int EmployeeId, int VendorId, int ProjectId, DateOnly ExpenseDate, decimal Amount,
    ExpenseCategory Category, DocumentType DocumentType, string Description, string ReceiptNumber, ExpenseStatus Status,
    DateTime CreatedAt, IReadOnlyList<SampleLine> Items, TimeOnly? SoldAt = null, int? VatRate = null, string? Participants = null,
    DateTime? UpdatedAt = null, DateTime? PaidAt = null, string? PaymentReference = null, bool BuyerNamed = false, bool CompanyCard = false);

/// <summary>A per diem. It is an expense too, so its Id continues the numbers of the expenses.</summary>
public sealed record SeedTrip(
    int Id, int EmployeeId, int ProjectId, string CountryCode, DateOnly From, TimeOnly LeftAt, DateOnly To, TimeOnly BackAt,
    string Purpose, ExpenseStatus Status, DateTime CreatedAt, DateTime? PaidAt = null, string? PaymentReference = null);

public sealed record SeedRegistryEntry(string Name, string Address, string City, string VatCode);

public sealed record SeedReceipt(int Id, int ExpenseId, DateTime UploadedAt, RecognitionStatus RecognitionStatus);

public sealed record SeedApproval(int Id, int ExpenseId, int ApproverId, ApprovalDecision Decision, string? Comment, DateTime DecidedAt);

public sealed record SeedMessage(int Id, int ExpenseId, int AuthorId, MessageKind Kind, string Text, DateTime SentAt);
