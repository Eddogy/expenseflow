namespace ExpenseFlow.Application.Services;

/// <summary>Kas žiūri: darbuotojo Id ir vaidmenys. Sudaroma iš ICurrentUser, kad kiti metodai nebeklaustų kelis kartus.</summary>
public sealed record Viewer(int? EmployeeId, bool IsManager, bool IsAccountant, bool IsAdmin);

public static class CurrentUserExtensions
{
    /// <summary>
    /// Vaidmuo galioja tik paskyrai, susietai su AKTYVIU darbuotoju: deaktyvuotas darbuotojas su dar galiojančiu
    /// prisijungimu neturi jokių teisių. Extension metodas – „priklijuoja“ metodą prie ICurrentUser (user.GetViewerAsync()).
    /// </summary>
    public static async Task<Viewer> GetViewerAsync(this ICurrentUser user, CancellationToken ct)
    {
        var employee = await user.GetEmployeeAsync(ct);
        if (employee is not { IsActive: true })
        {
            return new Viewer(null, IsManager: false, IsAccountant: false, IsAdmin: false);
        }

        return new Viewer(
            employee.Id,
            user.IsInRole(AppRoles.Vadovas),
            user.IsInRole(AppRoles.Buhalteris),
            user.IsInRole(AppRoles.Administratorius));
    }

    /// <summary>Veiksmams su SAVO išlaidomis reikia susieto ir aktyvaus darbuotojo; kitaip – 403.</summary>
    public static async Task<CurrentEmployee> RequireEmployeeAsync(this ICurrentUser user, CancellationToken ct)
    {
        var employee = await user.GetEmployeeAsync(ct)
            ?? throw new ForbiddenException("Paskyra dar nesusieta su darbuotoju – kreipkitės į administratorių.");
        if (!employee.IsActive)
        {
            throw new ForbiddenException("Darbuotojas deaktyvuotas.");
        }

        return employee;
    }
}

/// <summary>Kas ką mato ir gali tvirtinti: visos prieigos taisyklės vienoje vietoje.</summary>
public static class ExpenseAccess
{
    /// <summary>
    /// Kiekvienas mato tik tai, ką jam leidžia taisyklės. TIK buhalteris mato visas išlaidas; vadovas – savo, pavaldinių
    /// ir tų darbuotojų, kurie neturi aktyvaus vadovo; darbuotojas ir administratorius – tik savo (administratoriui
    /// finansų duomenų nereikia: mažiausių teisių principas). Svetima išlaida tiesiog „neegzistuoja“ (404), o ne
    /// „draudžiama“ (403): taip neatskleidžiame, kad tokia išlaida yra.
    /// IQueryable – užklausa dar NEįvykdyta: ši sąlyga virsta SQL WHERE, todėl atrenka pati duomenų bazė.
    /// </summary>
    public static IQueryable<Expense> VisibleTo(this IQueryable<Expense> query, Viewer viewer)
    {
        if (viewer.IsAccountant)
        {
            return query;
        }

        if (viewer.EmployeeId is not int me)
        {
            return query.Where(_ => false); // neprisijungęs ar deaktyvuotas nemato nieko
        }

        if (viewer.IsManager)
        {
            return query.Where(e => e.EmployeeId == me ||
                e.Employee.ManagerId == me ||
                e.Employee.ManagerId == null ||
                !e.Employee.Manager!.IsActive);
        }

        return query.Where(e => e.EmployeeId == me);
    }

    /// <summary>
    /// Ar išlaida patenka į vadovo „tvirtinimo sritį“: pavaldinio išlaida arba autoriaus be aktyvaus vadovo, bet ne
    /// savo paties. Tas pats, kas VisibleTo, tik atmintyje (reikia užkrauto Employee ir Employee.Manager).
    /// </summary>
    public static bool IsInApproverScope(Expense expense, Viewer viewer) =>
        viewer.IsManager &&
        viewer.EmployeeId is int me &&
        expense.EmployeeId != me &&
        (expense.Employee.ManagerId == me ||
         expense.Employee.ManagerId is null ||
         expense.Employee.Manager is { IsActive: false });

    /// <summary>Dokumentų failus mato autorius, tvirtinti galintis vadovas ir buhalteris; administratorius – ne (privatumas).</summary>
    public static bool CanViewReceipts(Expense expense, Viewer viewer) =>
        viewer.EmployeeId == expense.EmployeeId ||
        IsInApproverScope(expense, viewer) ||
        viewer.IsAccountant;
}

internal static class Paging
{
    public const int DefaultPageSize = 50;
    public const int MaxPageSize = 100;

    // Viršutinė riba, kad (page − 1) × size neperpildytų int, jei kas nors parašys ?page=2147483647
    public const int MaxPage = 100_000;

    public static (int Page, int Size) Normalize(int page, int size) =>
        (Math.Clamp(page, 1, MaxPage), size is < 1 or > MaxPageSize ? DefaultPageSize : size);
}

/// <summary>Kokius veiksmus gali atlikti tik tam tikras vaidmuo (gynyba gilyn: tą patį tikrina ir API, ir servisas).</summary>
public static class RoleExtensions
{
    /// <summary>
    /// Reikalauja bent vieno iš nurodytų vaidmenų (kitaip 403) ir susieto AKTYVAus darbuotojo. Grąžina patį darbuotoją.
    /// params – galima perduoti kelis vaidmenis per kablelį.
    /// </summary>
    public static async Task<CurrentEmployee> EnsureRoleAsync(this ICurrentUser user, CancellationToken ct, params string[] roles)
    {
        if (!roles.Any(user.IsInRole))
        {
            throw new ForbiddenException("Šiam veiksmui neturite teisių.");
        }

        return await user.RequireEmployeeAsync(ct);
    }
}

/// <summary>Išlaidų, kurias vadovas gali tvirtinti, atranka (LINQ, verčiama į SQL).</summary>
public static class ApprovalScope
{
    /// <summary>
    /// Vadovo „tvirtinimo sritis“: tiesioginių pavaldinių išlaidos (R2) ir darbuotojų be aktyvaus vadovo (R12: pvz.,
    /// direktoriaus išlaidas gali tvirtinti bet kuris kitas vadovas), bet ne savo paties (R11, keturių akių principas).
    /// </summary>
    public static IQueryable<Expense> ApprovableBy(this IQueryable<Expense> query, int managerId) =>
        query.Where(e => e.EmployeeId != managerId &&
            (e.Employee.ManagerId == managerId ||
             e.Employee.ManagerId == null ||
             !e.Employee.Manager!.IsActive));
}

/// <summary>Kasos kvitas yra silpnesnis dokumentas nei PVM sąskaita faktūra, todėl didesnėms sumoms rodomas įspėjimas.</summary>
public static class CashReceiptRules
{
    /// <summary>Riba eurais: kurui – 150 €, kitoms kategorijoms – 100 €.</summary>
    public static decimal LimitFor(ExpenseCategory category) => category == ExpenseCategory.Degalai ? 150m : 100m;

    public static bool IsOverLimit(DocumentType documentType, ExpenseCategory category, decimal amount) =>
        documentType == DocumentType.KasosKvitas && amount > LimitFor(category);
}

/// <summary>
/// Optimistinis lygiagretumas: du žmonės atidarė tą pačią išlaidą; pirmas išsaugojo, antras turi senos versijos kopiją.
/// Antram išsaugant duomenų bazė mato, kad RowVersion jau kita, ir pakeitimas atmetamas (409), o ne tyliai perrašo pirmo darbą.
/// </summary>
internal static class Concurrency
{
    public const string Message = "Išlaidą ką tik pakeitė kitas naudotojas – atnaujinkite puslapį.";

    /// <summary>Išsaugo; jei įrašą tuo metu pakeitė kitas naudotojas – 409.</summary>
    public static async Task SaveWithConcurrencyCheckAsync(this IAppDbContext db, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException(Message);
        }
    }

    /// <summary>Nustato versiją, kurią klientas matė: EF ją palygins su dabartine DB reikšme.</summary>
    public static void UseClientRowVersion(this IAppDbContext db, Expense expense, byte[] rowVersion) =>
        db.Entry(expense).Property(e => e.RowVersion).OriginalValue = rowVersion;
}
