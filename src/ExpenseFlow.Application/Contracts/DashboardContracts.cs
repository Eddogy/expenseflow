namespace ExpenseFlow.Application.Contracts;

// Pradžios puslapis, audito žurnalas ir „Mano duomenys“.

/// <summary>Savo išlaidų kiekis ir suma pagal būseną (pradžios kortelės).</summary>
public sealed record StatusTotal(ExpenseStatus Status, int Count, decimal Sum);

/// <summary>
/// „Reikia jūsų dėmesio“ eilutė: konkretus įrašas, kuriam reikia šio žmogaus veiksmo. To – kur nuveda paspaudus,
/// Note – kodėl reikia dėmesio.
/// </summary>
public sealed record AttentionItemDto(string Key, string To, string Label, string Text, decimal? Amount, string Note);

/// <summary>Mėnesio sumos diagramai: Done – patvirtinta ar apmokėta, Waiting – pateikta, dar nespręsta. Month – „2026-11“.</summary>
public sealed record MonthTotalDto(string Month, decimal Done, decimal Waiting);

/// <summary>Skaičiai prie meniu punktų ir varpelio. Nulis reiškia, kad nieko nelaukia.</summary>
public sealed record MenuCounts(int ToFix, int Approvals, int Payments, int PendingAccounts);

public sealed record ManagerDashboard(int PendingApprovals, int WithWarnings, IReadOnlyList<MonthTotalDto> Months);

public sealed record AccountantDashboard(
    int AwaitingCount,
    decimal AwaitingAmount,
    int PaidCount,
    decimal PaidAmount,
    IReadOnlyList<MonthTotalDto> Months);

public sealed record AdminDashboard(int ActiveEmployees, int TotalEmployees, int ActiveProjects, int TotalProjects, int PendingAccounts);

/// <summary>Pradžios puslapis: kiekviena dalis užpildoma tik turintiems atitinkamą vaidmenį (kitiems – null).</summary>
public sealed record DashboardDto(
    string DisplayName,
    IReadOnlyList<StatusTotal> MyExpenses,
    IReadOnlyList<ExpenseListItem> RecentExpenses,
    IReadOnlyList<AttentionItemDto> Attention,
    MenuCounts Counts,
    ManagerDashboard? Manager,
    AccountantDashboard? Accountant,
    AdminDashboard? Admin);

/// <summary>Audito žurnalo eilutė. Žurnale – tik KAS pasikeitė, be asmens duomenų (pats IBAN ar failo vardas nerašomi).</summary>
public sealed record AuditLogDto(
    long Id,
    DateTime OccurredAt,
    string? UserId,
    string? UserEmail,
    string Action,
    string EntityType,
    string EntityId,
    string? Details);

/// <summary>Naudotojas, palikęs bent vieną audito įrašą (filtro „Naudotojas“ sąrašui).</summary>
public sealed record AuditUserDto(string Id, string Email);

public sealed record AuditPage(IReadOnlyList<AuditLogDto> Items, int TotalCount, int Page, int PageSize);

/// <summary>Audito filtrai. Tuščias (null) filtras reiškia „be apribojimo“. From ir To – Lietuvos dienos.</summary>
public sealed record AuditFilter(DateOnly? From, DateOnly? To, string? UserId, string? Action, int Page = 1, int PageSize = 50);

/// <summary>„Mano duomenys“: ką sistema saugo apie prisijungusį žmogų (BDAR: susipažinimo ir perkėlimo teisės).</summary>
public sealed record MyDataDto(
    string Email,
    IReadOnlyList<string> Roles,
    EmployeeDto? Employee,
    IReadOnlyList<ExpenseListItem> Expenses,
    DateTime ExportedAt);
