namespace ExpenseFlow.Application.Services;

/// <summary>Kas žiūri: darbuotojo Id ir vaidmenys. Sudaroma iš ICurrentUser, kad kiti metodai nebeklaustų kelis kartus.</summary>
public sealed record Viewer(int? EmployeeId, bool IsManager, bool IsAccountant, bool IsAdmin);

public static class CurrentUserExtensions
{
    /// <summary>Vaidmuo galioja tik paskyrai, susietai su aktyviu darbuotoju.</summary>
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
    /// Ką mato kiekvienas vaidmuo: buhalteris – viską, vadovas – savo, pavaldinių ir darbuotojų be vadovo,
    /// kiti – tik savo. Svetima išlaida grąžina 404, ne 403, kad neatskleistume, jog ji yra. Filtruoja pati DB.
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
    /// Ar išlaida patenka į vadovo tvirtinimo sritį (tas pats kaip VisibleTo, tik atmintyje).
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

/// <summary>Vaidmenų patikra servise (API tikrina tą patį – gynyba gilyn).</summary>
public static class RoleExtensions
{
    /// <summary>Reikalauja vieno iš vaidmenų ir aktyvaus darbuotojo, kitaip 403.</summary>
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
    /// Tiesioginių pavaldinių (R2) ir darbuotojų be aktyvaus vadovo (R12) išlaidos, bet ne savo (R11).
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
/// Optimistinis lygiagretumas: jei įrašą jau pakeitė kitas, išsaugojimas atmetamas su 409.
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
