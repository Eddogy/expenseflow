namespace ExpenseFlow.Application.Contracts;

// The home page, the audit log and "My data".

/// <summary>The number and total of a person's own expenses in one status (cards of the home page).</summary>
public sealed record StatusTotal(ExpenseStatus Status, int Count, decimal Sum);

/// <summary>
/// A row of "Needs your attention": one item that waits for this person's action. To is where a click leads,
/// Note is why it needs attention.
/// </summary>
public sealed record AttentionItemDto(string Key, string To, string Label, string Text, decimal? Amount, string Note);

/// <summary>Amounts by month: Done is approved or paid, Waiting is submitted but not decided. Month is "2026-11".</summary>
public sealed record MonthTotalDto(string Month, decimal Done, decimal Waiting);

/// <summary>The numbers next to menu items and on the bell. Zero means that nothing waits.</summary>
public sealed record MenuCounts(int ToFix, int Approvals, int Payments, int PendingAccounts);

public sealed record ManagerDashboard(int PendingApprovals, int WithWarnings, IReadOnlyList<MonthTotalDto> Months);

public sealed record AccountantDashboard(
    int AwaitingCount,
    decimal AwaitingAmount,
    int PaidCount,
    decimal PaidAmount,
    IReadOnlyList<MonthTotalDto> Months);

/// <summary>
/// NotJoined – active people who cannot sign in yet. Setup – what is left before the company can work; null when everything is ready.
/// </summary>
public sealed record AdminDashboard(int ActiveEmployees, int NotJoined, int PendingAccounts, SetupSteps? Setup);

/// <summary>The first steps in a new company, true for those already done.</summary>
public sealed record SetupSteps(bool HasCompanyAccount, bool HasPeople, bool HasAccountant);

/// <summary>
/// How many days it usually takes, from the expenses paid in the last 90 days; null when there are too few of them.
/// MoneyBack – from handing in to the money, Decision – until the manager decides, Payment – from the approval to the money,
/// MyDecision – how fast the signed-in manager decides.
/// </summary>
public sealed record WaitingTimesDto(int? MoneyBackDays, int? DecisionDays, int? PaymentDays, int? MyDecisionDays);

/// <summary>
/// What others did with one's own expense: a manager asked or decided, accounting paid. Words is what the person wrote.
/// </summary>
public sealed record ExpenseNewsDto(int ExpenseId, string Title, decimal Amount, ExpenseNewsKind Kind, string ByName, string? Words, DateTime At);

/// <summary>The home page: each part is filled in only for those who have the role (null for the others).</summary>
public sealed record DashboardDto(
    string DisplayName,
    IReadOnlyList<StatusTotal> MyExpenses,
    IReadOnlyList<ExpenseNewsDto> News,
    IReadOnlyList<AttentionItemDto> Attention,
    MenuCounts Counts,
    ManagerDashboard? Manager,
    AccountantDashboard? Accountant,
    AdminDashboard? Admin);

/// <summary>
/// A row of the audit log. The log has only WHAT changed, without personal data (no IBAN or file name).
/// UserName – the person, or the email of an account that belongs to nobody.
/// </summary>
public sealed record AuditLogDto(
    long Id,
    DateTime OccurredAt,
    string? UserId,
    string? UserName,
    string Action,
    string EntityType,
    string EntityId,
    string? Details);

/// <summary>A user who has at least one entry in the audit log (for the "User" filter).</summary>
public sealed record AuditUserDto(string Id, string Name);

public sealed record AuditPage(IReadOnlyList<AuditLogDto> Items, int TotalCount, int Page, int PageSize);

/// <summary>Filters of the audit log. An empty (null) filter means "no limit". From and To are Lithuanian days.</summary>
public sealed record AuditFilter(DateOnly? From, DateOnly? To, string? UserId, string? Action, int Page = 1, int PageSize = 50);

/// <summary>"My data": what the system keeps about the signed-in person (GDPR: the rights of access and portability).</summary>
public sealed record MyDataDto(
    string Email,
    IReadOnlyList<string> Roles,
    EmployeeDto? Employee,
    IReadOnlyList<ExpenseListItem> Expenses,
    IReadOnlyList<MyMessageDto> Messages,
    IReadOnlyList<MyTripDto> Trips,
    DateTime ExportedAt);

/// <summary>A question, an answer or a reminder of this person.</summary>
public sealed record MyMessageDto(int ExpenseId, MessageKind Kind, string Text, DateTime SentAt);

/// <summary>Where this person was and when: the days and hours of a business trip.</summary>
public sealed record MyTripDto(int ExpenseId, string CountryCode, DateOnly From, TimeOnly LeftAt, DateOnly To, TimeOnly BackAt);
