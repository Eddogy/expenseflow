using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Infrastructure.Audit;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Support;

/// <summary>The world of the service tests: an InMemory database, stopped time and a few employees; a new one for each test.</summary>
public sealed class TestWorld : IDisposable
{
    /// <summary>"Now" in all tests is 2026-09-15 12:00 in Lithuania (09:00 UTC).</summary>
    public static readonly DateTimeOffset Now = new(2026, 9, 15, 9, 0, 0, TimeSpan.Zero);
    public static readonly DateOnly Today = new(2026, 9, 15);

    public TestWorld()
    {
        Time = new FakeTimeProvider(Now);

        // Each test has its own database in memory
        _options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning)).Options;
        Db = new AppDbContext(_options, Time);
        User = new FakeCurrentUser();

        // The structure: director → managers → employees
        Director = AddEmployee("Tomas", "Kazlauskas", managerId: null);
        Manager = AddEmployee("Eglė", "Petrauskienė", Director.Id);
        OtherManager = AddEmployee("Mantas", "Jankauskas", Director.Id);
        Worker = AddEmployee("Paulius", "Jankauskas", Manager.Id);
        Colleague = AddEmployee("Greta", "Rimkutė", Manager.Id);
        Accountant = AddEmployee("Gabija", "Žukauskienė", Director.Id);
        Admin = AddEmployee("Lukas", "Butkus", Director.Id);

        Vendor = new Vendor { Name = "Oktana, UAB", VatCode = "LT100000001", CompanyCode = "100000001", City = "Kaunas", Category = ExpenseCategory.Fuel };
        Project = new Project
        {
            Code = "PRJ-2026-001",
            Name = "Test project",
            ClientName = "Klientas",
            BudgetLimit = 1000m,
            StartDate = new DateOnly(2026, 1, 1),
            ManagerId = Manager.Id,
        };
        Db.Vendors.Add(Vendor);
        Db.Projects.Add(Project);
        Db.SaveChanges();

        GiveRole(Accountant, AppRoles.Accountant); // she is the accountant even when somebody else is signed in
        // Only a person with the "Manager" role can be somebody's manager
        GiveRole(Director, AppRoles.Manager);
        GiveRole(Manager, AppRoles.Manager);
        GiveRole(OtherManager, AppRoles.Manager);
    }

    private readonly DbContextOptions<AppDbContext> _options;

    public FakeTimeProvider Time { get; }
    public AppDbContext Db { get; }
    public FakeCurrentUser User { get; }

    public Employee Director { get; }
    public Employee Manager { get; }
    public Employee OtherManager { get; }
    public Employee Worker { get; }
    public Employee Colleague { get; }
    public Employee Accountant { get; }
    public Employee Admin { get; }
    public Vendor Vendor { get; }
    public Project Project { get; }

    public IAuditLog Audit => new AuditLogWriter(Db, User, Time);

    public MemoryReceiptStorage Storage { get; } = new();

    /// <summary>A new context for the same database, as in a real request: it catches a missing Include.</summary>
    public AppDbContext FreshDb() => new(_options, Time);

    public FakeUserDirectory Directory { get; } = new();

    /// <summary>Links an employee with an account and gives a role, so that the services can check it.</summary>
    public void GiveRole(Employee employee, string role)
    {
        employee.IdentityUserId = $"user-{employee.Id}"; // the same Id as FakeCurrentUser returns
        Db.SaveChanges();
        Directory.Roles.Add((employee.IdentityUserId, role));
    }

    public FakeAccountSessions Sessions { get; } = new();

    public EmployeeService EmployeeService() => new(Db, User, Sessions, Directory, Audit);

    public ExpenseWarningCalculator Warnings => new(Db);
    public ApprovalService ApprovalService() => new(Db, User, Audit, Time, Warnings);
    public FakeBankGateway Bank { get; } = new();
    public CompanyOptions Company { get; } = new() { Name = "Logitera, UAB", Iban = "LT781000022202000300" };
    private PayerRules Payers => new(Db, User, Directory);
    public PaymentService PaymentService() => new(Db, User, Payers, Audit, Time, Warnings);
    public PaymentOrderUpdater PaymentOrderUpdater() => new(Db, Bank, Audit, Time);
    public PaymentOrderService PaymentOrderService() => new(Db, Payers, PaymentOrderUpdater(), Bank,
        new ExpenseFlow.Infrastructure.Bank.SepaPaymentFile(), CompanyService(), Time);
    public DashboardService DashboardService() => new(Db, User, Directory, ApprovalService(), PaymentService(), CompanyService(), Time);
    public AuditQueryService AuditQueryService() => new(Db, User, Directory);
    public MyDataService MyDataService() => new(Db, User, Time);
    public ReportService ReportService() => new(Db, User, Time, new ExpenseFlow.Infrastructure.Reports.PdfReportGenerator(), [new ExpenseFlow.Infrastructure.Export.CsvExportFormat(), new ExpenseFlow.Infrastructure.Export.XmlExportFormat()]);

    public FakeVatRegistry Registry { get; } = new();
    public VendorService VendorService() => new(Db, User, Registry, Time);
    public VendorRegistryService VendorRegistryService() => new(Db, User, Registry, VendorService(), Audit, Time);
    public CompanyService CompanyService() => new(Db, User, Registry, Audit, Microsoft.Extensions.Options.Options.Create(Company));
    public LookupService LookupService() => new(Db, User, CompanyService());
    public FakeInvitedAccounts Accounts { get; } = new();
    public PeopleImportService PeopleImportService() => new(Db, User, Accounts, Directory, Audit, Time);

    private ExpenseDateRules DateRules => new(Db, Time);
    public ExpenseService ExpenseService() => new(Db, User, Audit, Storage, DateRules, Time);
    public TripService TripService() => new(Db, User, Audit, DateRules, ExpenseService(), CompanyService());
    public ReceiptService ReceiptService() => new(Db, User, Storage, Audit, Time);
    public ExpenseSheetService ExpenseSheetService(IExpenseSheetPdf pdf) => new(ExpenseService(), ReceiptService(), CompanyService(), pdf, Time);

    /// <summary>A valid request to create an expense, as the website would send it.</summary>
    public ExpenseRequest Request(decimal amount = 50m, DateOnly? date = null, string receipt = "CK-0001",
        int? vendorId = null, int? projectId = null, int vatRate = 21,
        ExpenseCategory category = ExpenseCategory.Fuel, string? participants = null) =>
        new(vendorId ?? Vendor.Id, projectId ?? Project.Id, date ?? Today.AddDays(-1), amount, vatRate, null,
            category, DocumentType.CashReceipt, "Fuel for a business trip", participants, receipt);

    /// <summary>A valid request to correct one; the version is empty, because the InMemory database does not check it.</summary>
    public UpdateExpenseRequest UpdateRequest(decimal amount = 50m, DateOnly? date = null, string receipt = "CK-0001",
        int? vendorId = null, int? projectId = null, int vatRate = 21,
        ExpenseCategory category = ExpenseCategory.Fuel, string? participants = null) =>
        new(Request(amount, date, receipt, vendorId, projectId, vatRate, category, participants), []);

    /// <summary>Two full days in Latvia, back yesterday: 2 × €44.</summary>
    public TripRequest Trip(DateOnly? from = null, DateOnly? to = null, string country = "LV", string leftAt = "07:00", string backAt = "19:30") =>
        new(new TripDates(country, from ?? Today.AddDays(-2), TimeOnly.Parse(leftAt), to ?? Today.AddDays(-1), TimeOnly.Parse(backAt)),
            Project.Id, "Meeting with the client in Riga");

    /// <summary>The fields of a valid expense: each test changes only what matters to it.</summary>
    public ExpenseDetails Details(decimal amount = 50m, DateOnly? date = null, string receipt = "CK-0001",
        ExpenseCategory category = ExpenseCategory.Fuel, DocumentType document = DocumentType.CashReceipt) =>
        new(Vendor.Id, Project.Id, date ?? Today.AddDays(-1), amount, 21, null, category,
            document, "Fuel for a business trip", null, receipt);

    /// <summary>An expense in the database: by default the employee's, with one document and the status "Submitted".</summary>
    public Expense AddExpense(Employee? author = null, ExpenseDetails? details = null, bool withReceipt = true)
    {
        var who = author ?? Worker;
        var expense = Expense.Create(who.Id, details ?? Details());
        if (withReceipt)
        {
            var storedName = Guid.NewGuid() + ".jpg";
            expense.AddReceipt(new Receipt { FileName = "c.jpg", StoredName = storedName, ContentType = "image/jpeg", UploadedAt = Time.GetUtcNow().UtcDateTime }, who.Id);
            Storage.Files.Add(storedName); // the "file" is in the fake store
        }

        Db.Expenses.Add(expense);
        Db.SaveChanges();
        return expense;
    }

    /// <summary>Signs in as the given employee with the given roles.</summary>
    public void LoginAs(Employee employee, params string[] roles) => User.Set(employee, roles);

    private Employee AddEmployee(string first, string last, int? managerId)
    {
        var employee = new Employee
        {
            FirstName = first,
            LastName = last,
            Email = $"{first}.{last}@logitera.lt".ToLowerInvariant(),
            ManagerId = managerId,
            HireDate = new DateOnly(2020, 1, 1),
            Iban = "LT717300010123456789",
        };
        Db.Employees.Add(employee);
        Db.SaveChanges();
        return employee;
    }

    public void Dispose() => Db.Dispose();
}

/// <summary>A fake signed-in user: the test says who it is and with what roles.</summary>
public sealed class FakeCurrentUser : ICurrentUser
{
    private CurrentEmployee? _employee;
    private readonly List<string> _roles = [];

    public string? UserId => _employee is null ? null : $"user-{_employee.Id}";
    public string? Email => null;
    public IReadOnlyList<string> Roles => _roles;
    public bool IsInRole(string role) => _roles.Contains(role);
    public Task<CurrentEmployee?> GetEmployeeAsync(CancellationToken ct = default) => Task.FromResult(_employee);

    public void Set(Employee employee, params string[] roles)
    {
        _employee = new CurrentEmployee(employee.Id, employee.FullName, employee.IsActive);
        _roles.Clear();
        _roles.AddRange(roles);
    }

    /// <summary>An account not linked with an employee.</summary>
    public void Clear()
    {
        _employee = null;
        _roles.Clear();
    }
}

/// <summary>A fake directory of accounts: knows only the roles the test has given (pairs of account Id + role).</summary>
public sealed class FakeUserDirectory : IUserDirectory
{
    public HashSet<(string UserId, string Role)> Roles { get; } = [];

    public Task<int> CountPendingAccountsAsync(CancellationToken ct = default) => Task.FromResult(0);
    public Task<IReadOnlyList<(string Id, string Email)>> ListPendingAccountsAsync(CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<(string Id, string Email)>>([]);
    public Task<int> CountAccountsAsync(CancellationToken ct = default) => Task.FromResult(Roles.Count);
    public Task<int> CountNotJoinedAsync(CancellationToken ct = default) => Task.FromResult(0);

    public Task<IReadOnlyDictionary<string, string>> GetEmailsAsync(IEnumerable<string> userIds, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyDictionary<string, string>>(new Dictionary<string, string>());

    public Task<bool> IsInRoleAsync(string userId, string role, CancellationToken ct = default) =>
        Task.FromResult(Roles.Contains((userId, role)));

    public Task<IReadOnlyList<string>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<string>>([.. Roles.Where(r => r.Role == role).Select(r => r.UserId)]);
}

/// <summary>Fake accounts of invited people: remembers who got which rights.</summary>
public sealed class FakeInvitedAccounts : IInvitedAccounts
{
    public HashSet<string> Registered { get; } = [];
    public Dictionary<string, IReadOnlyCollection<string>> Created { get; } = [];

    public Task<IReadOnlySet<string>> WhichExistAsync(IReadOnlyCollection<string> emails, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlySet<string>>(emails.Where(Registered.Contains).ToHashSet());

    public Task<string> CreateAsync(string email, IReadOnlyCollection<string> roles, CancellationToken ct = default)
    {
        Created[email] = roles;
        return Task.FromResult("account of " + email);
    }
}

/// <summary>A fake file store: keeps only the names, so that deleting can be checked.</summary>
public sealed class MemoryReceiptStorage : IReceiptStorage
{
    public HashSet<string> Files { get; } = [];

    public Task SaveAsync(string storedName, Stream content, CancellationToken ct = default)
    {
        Files.Add(storedName);
        return Task.CompletedTask;
    }

    public Task<Stream?> OpenReadAsync(string storedName, CancellationToken ct = default) =>
        Task.FromResult<Stream?>(Files.Contains(storedName) ? new MemoryStream() : null);

    public Task DeleteAsync(string storedName, CancellationToken ct = default)
    {
        Files.Remove(storedName);
        return Task.CompletedTask;
    }
}

/// <summary>A register of VAT payers that knows only what the test has told it, and counts the questions.</summary>
public sealed class FakeVatRegistry : IVatRegistry
{
    public Dictionary<string, VatRegistryAnswer> Answers { get; } = [];
    public int Asked { get; private set; }

    public Task<VatRegistryAnswer> FindAsync(string vatCode, CancellationToken ct = default)
    {
        Asked++;
        return Task.FromResult(Answers.GetValueOrDefault(vatCode, VatRegistryAnswer.Unknown));
    }
}

/// <summary>A bank under the test's control: the test says what a person did on its page and how the bank answers.</summary>
public sealed class FakeBankGateway : IBankGateway
{
    private readonly Dictionary<string, BankOrder> _orders = [];

    public bool IsConnected { get; set; } = true;

    /// <summary>What the bank says about each transfer. At first nobody has confirmed anything.</summary>
    public Func<BankOrderLine, TransferAnswerKind> Decide { get; set; } = _ => TransferAnswerKind.NotConfirmed;

    public LocalizedText Reason { get; set; } = "The bank does not know this account. Check the IBAN of the employee.";

    /// <summary>No answer to anything.</summary>
    public bool IsDown { get; set; }

    /// <summary>The bank has lost its memory.</summary>
    public bool HasForgotten { get; set; }

    /// <summary>Runs while an order is being handed over, to look at the database at that moment.</summary>
    public Action? DuringStart { get; set; }

    /// <summary>Every order the bank has heard about.</summary>
    public List<BankOrder> Started { get; } = [];

    public void EverybodyIsPaid() => Decide = _ => TransferAnswerKind.Paid;

    public Task<BankPayment> StartAsync(BankOrder order, CancellationToken ct = default)
    {
        DuringStart?.Invoke();
        Started.Add(order);
        if (IsDown)
        {
            throw new BankUnavailableException("No answer.");
        }

        var id = $"P{Started.Count}";
        _orders[id] = order;
        return Task.FromResult(new BankPayment(id, $"https://bank.test/pay/{id}"));
    }

    public Task<IReadOnlyList<TransferAnswer>> AskAsync(string bankPaymentId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<TransferAnswer>>([.. Find(bankPaymentId).Lines.Select(line => Decide(line) switch
        {
            TransferAnswerKind.Paid => new TransferAnswer(line.EndToEndId, TransferAnswerKind.Paid, "BANK-" + line.EndToEndId),
            TransferAnswerKind.Refused => new TransferAnswer(line.EndToEndId, TransferAnswerKind.Refused, Reason: Reason),
            var other => new TransferAnswer(line.EndToEndId, other),
        })]);

    public Task<bool> CancelAsync(string bankPaymentId, CancellationToken ct = default)
    {
        if (Find(bankPaymentId).Lines.Any(line => Decide(line) != TransferAnswerKind.NotConfirmed))
        {
            return Task.FromResult(false);
        }

        Decide = _ => TransferAnswerKind.Cancelled;
        return Task.FromResult(true);
    }

    private BankOrder Find(string id) =>
        IsDown ? throw new BankUnavailableException("No answer.")
        : HasForgotten ? throw new BankPaymentUnknownException(id)
        : _orders[id];
}

/// <summary>Fake ending of sessions: only writes down for whom it was called.</summary>
public sealed class FakeAccountSessions : IAccountSessions
{
    public List<string> Invalidated { get; } = [];
    public List<string> Revoked { get; } = [];

    public Task InvalidateAsync(string userId, CancellationToken ct = default)
    {
        Invalidated.Add(userId);
        return Task.CompletedTask;
    }

    public Task RevokeAccessAsync(string userId, CancellationToken ct = default)
    {
        Revoked.Add(userId);
        return Task.CompletedTask;
    }
}
