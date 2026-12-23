using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Infrastructure.Audit;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Support;

/// <summary>Servisų testų aplinka: InMemory DB, sustabdytas laikas ir keli darbuotojai; kiekvienam testui – nauja.</summary>
public sealed class TestWorld : IDisposable
{
    /// <summary>„Dabar“ visuose testuose – 2026-09-15 12:00 Lietuvos laiku (09:00 UTC).</summary>
    public static readonly DateTimeOffset Now = new(2026, 9, 15, 9, 0, 0, TimeSpan.Zero);
    public static readonly DateOnly Today = new(2026, 9, 15);

    public TestWorld()
    {
        Time = new FakeTimeProvider(Now);

        // Kiekvienam testui – atskira DB atmintyje
        _options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning)).Options;
        Db = new AppDbContext(_options, Time);
        User = new FakeCurrentUser();

        // Organizacijos schema: direktorius → vadovai → darbuotojai
        Director = AddEmployee("Tomas", "Kazlauskas", managerId: null);
        Manager = AddEmployee("Eglė", "Petrauskienė", Director.Id);
        OtherManager = AddEmployee("Mantas", "Jankauskas", Director.Id);
        Worker = AddEmployee("Paulius", "Jankauskas", Manager.Id);
        Colleague = AddEmployee("Greta", "Rimkutė", Manager.Id);
        Accountant = AddEmployee("Gabija", "Žukauskienė", Director.Id);
        Admin = AddEmployee("Lukas", "Butkus", Director.Id);

        Vendor = new Vendor { Name = "Oktana, UAB", VatCode = "LT100000001", CompanyCode = "100000001", City = "Kaunas", Category = ExpenseCategory.Degalai };
        Project = new Project
        {
            Code = "PRJ-2026-001",
            Name = "Bandomasis projektas",
            ClientName = "Klientas",
            BudgetLimit = 1000m,
            StartDate = new DateOnly(2026, 1, 1),
            ManagerId = Manager.Id,
        };
        Db.Vendors.Add(Vendor);
        Db.Projects.Add(Project);
        Db.SaveChanges();

        GiveRole(Accountant, AppRoles.Buhalteris); // buhalterė ir tada, kai prisijungęs kitas
        // Kitų vadovu galima paskirti tik turintį vaidmenį „Vadovas“
        GiveRole(Director, AppRoles.Vadovas);
        GiveRole(Manager, AppRoles.Vadovas);
        GiveRole(OtherManager, AppRoles.Vadovas);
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

    /// <summary>Naujas kontekstas į tą pačią DB, kaip tikroje užklausoje: pagauna trūkstamą Include.</summary>
    public AppDbContext FreshDb() => new(_options, Time);

    public FakeUserDirectory Directory { get; } = new();

    /// <summary>Susieja darbuotoją su paskyra ir suteikia vaidmenį, kad servisai galėtų jį patikrinti.</summary>
    public void GiveRole(Employee employee, string role)
    {
        employee.IdentityUserId = $"user-{employee.Id}"; // toks pat Id, kokį grąžina FakeCurrentUser
        Db.SaveChanges();
        Directory.Roles.Add((employee.IdentityUserId, role));
    }

    public FakeAccountSessions Sessions { get; } = new();

    public EmployeeService EmployeeService() => new(Db, User, Sessions, Directory, Audit);

    public ExpenseWarningCalculator Warnings => new(Db);
    public ApprovalService ApprovalService() => new(Db, User, Audit, Time, Warnings);
    public FakeBankGateway Bank { get; } = new();
    public PaymentService PaymentService() => new(Db, User, Directory, Audit, Time, Warnings, Bank);
    public DashboardService DashboardService() => new(Db, User, Directory, ApprovalService(), PaymentService(), Time);
    public AuditQueryService AuditQueryService() => new(Db, User, Directory);
    public MyDataService MyDataService() => new(Db, User, Time);
    public ReportService ReportService() => new(Db, User, Time, new ExpenseFlow.Infrastructure.Reports.PdfReportGenerator(), [new ExpenseFlow.Infrastructure.Export.CsvExportFormat(), new ExpenseFlow.Infrastructure.Export.XmlExportFormat()]);

    public ExpenseService ExpenseService() => new(Db, User, Audit, Storage, Time);
    public ReceiptService ReceiptService() => new(Db, User, Storage, Audit, Time);

    /// <summary>Tinkama išlaidos kūrimo užklausa, kaip ją atsiųstų svetainė.</summary>
    public ExpenseRequest Request(decimal amount = 50m, DateOnly? date = null, string receipt = "CK-0001",
        int? vendorId = null, int? projectId = null, int vatRate = 21,
        ExpenseCategory category = ExpenseCategory.Degalai, string? participants = null) =>
        new(vendorId ?? Vendor.Id, projectId ?? Project.Id, date ?? Today.AddDays(-1), amount, vatRate, null,
            category, DocumentType.KasosKvitas, "Kuras komandiruotei", participants, receipt);

    /// <summary>Tinkama taisymo užklausa; versija tuščia, nes InMemory DB jos netikrina.</summary>
    public UpdateExpenseRequest UpdateRequest(decimal amount = 50m, DateOnly? date = null, string receipt = "CK-0001",
        int? vendorId = null, int? projectId = null, int vatRate = 21,
        ExpenseCategory category = ExpenseCategory.Degalai, string? participants = null) =>
        new(Request(amount, date, receipt, vendorId, projectId, vatRate, category, participants), []);

    /// <summary>Tinkamos išlaidos laukai: kiekvienas testas pakeičia tik tai, kas jam svarbu.</summary>
    public ExpenseDetails Details(decimal amount = 50m, DateOnly? date = null, string receipt = "CK-0001",
        ExpenseCategory category = ExpenseCategory.Degalai, DocumentType document = DocumentType.KasosKvitas) =>
        new(Vendor.Id, Project.Id, date ?? Today.AddDays(-1), amount, 21, null, category,
            document, "Kuras komandiruotei", null, receipt);

    /// <summary>Išlaida duomenų bazėje: pagal nutylėjimą – darbuotojo, su vienu čekiu, būsena „Pateikta“.</summary>
    public Expense AddExpense(Employee? author = null, ExpenseDetails? details = null, bool withReceipt = true)
    {
        var who = author ?? Worker;
        var expense = Expense.Create(who.Id, details ?? Details());
        if (withReceipt)
        {
            var storedName = Guid.NewGuid() + ".jpg";
            expense.AddReceipt(new Receipt { FileName = "c.jpg", StoredName = storedName, ContentType = "image/jpeg", UploadedAt = Time.GetUtcNow().UtcDateTime }, who.Id);
            Storage.Files.Add(storedName); // „failas“ yra netikroje saugykloje
        }

        Db.Expenses.Add(expense);
        Db.SaveChanges();
        return expense;
    }

    /// <summary>Prisijungia kaip nurodytas darbuotojas su nurodytais vaidmenimis.</summary>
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
        };
        Db.Employees.Add(employee);
        Db.SaveChanges();
        return employee;
    }

    public void Dispose() => Db.Dispose();
}

/// <summary>Netikras prisijungęs naudotojas: testas pats nurodo, kas jis ir kokie jo vaidmenys.</summary>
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

    /// <summary>Paskyra, nesusieta su darbuotoju.</summary>
    public void Clear()
    {
        _employee = null;
        _roles.Clear();
    }
}

/// <summary>Netikras paskyrų katalogas: žino tik tai, kam testas suteikė vaidmenį (pora „paskyros Id + vaidmuo“).</summary>
public sealed class FakeUserDirectory : IUserDirectory
{
    public HashSet<(string UserId, string Role)> Roles { get; } = [];

    public Task<int> CountPendingAccountsAsync(CancellationToken ct = default) => Task.FromResult(0);
    public Task<IReadOnlyList<(string Id, string Email)>> ListPendingAccountsAsync(CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<(string Id, string Email)>>([]);
    public Task<int> CountAccountsAsync(CancellationToken ct = default) => Task.FromResult(Roles.Count);

    public Task<IReadOnlyDictionary<string, string>> GetEmailsAsync(IEnumerable<string> userIds, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyDictionary<string, string>>(new Dictionary<string, string>());

    public Task<bool> IsInRoleAsync(string userId, string role, CancellationToken ct = default) =>
        Task.FromResult(Roles.Contains((userId, role)));

    public Task<IReadOnlyList<string>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<string>>([.. Roles.Where(r => r.Role == role).Select(r => r.UserId)]);
}

/// <summary>Netikra failų saugykla: saugo tik vardus, kad būtų galima patikrinti trynimą.</summary>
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

/// <summary>
/// A bank under the test's control: numbers TEST-1, TEST-2…, refuses IBANs from RejectIbans, and can lose its answer.
/// </summary>
public sealed class FakeBankGateway : IBankGateway
{
    private readonly Dictionary<string, TransferAnswer> _answers = [];

    /// <summary>Orders the bank really carried out. A repeated order is not added again.</summary>
    public List<TransferOrder> Sent { get; } = [];
    public HashSet<string> RejectIbans { get; } = [];

    /// <summary>The bank does the work, but the answer never reaches us.</summary>
    public bool LoseAnswer { get; set; }

    /// <summary>Runs while the order is at the bank, to look at the database in the middle of a payment.</summary>
    public Action? DuringSend { get; set; }

    public Task<TransferAnswer> SendAsync(TransferOrder order, CancellationToken ct = default)
    {
        DuringSend?.Invoke();
        if (!_answers.TryGetValue(order.EndToEndId, out var answer))
        {
            if (RejectIbans.Contains(order.BeneficiaryIban))
            {
                answer = TransferAnswer.Rejected("Bankas atmetė: neteisinga gavėjo sąskaita.");
            }
            else
            {
                Sent.Add(order);
                answer = TransferAnswer.Ok($"TEST-{Sent.Count}");
            }

            _answers[order.EndToEndId] = answer;
        }

        return LoseAnswer ? throw new BankUnavailableException("No answer.") : Task.FromResult(answer);
    }
}

/// <summary>Netikras sesijų nutraukimas: tik užsirašo, kam buvo iškviestas.</summary>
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
