namespace ExpenseFlow.Application.Services;

/// <summary>Who is looking: the Id of the employee and the roles. Made from ICurrentUser once, so that other methods do not ask again.</summary>
public sealed record Viewer(int? EmployeeId, bool IsManager, bool IsAccountant, bool IsAdmin);

public static class CurrentUserExtensions
{
    /// <summary>A role works only for an account linked with an active employee.</summary>
    public static async Task<Viewer> GetViewerAsync(this ICurrentUser user, CancellationToken ct)
    {
        var employee = await user.GetEmployeeAsync(ct);
        if (employee is not { IsActive: true })
        {
            return new Viewer(null, IsManager: false, IsAccountant: false, IsAdmin: false);
        }

        return new Viewer(
            employee.Id,
            user.IsInRole(AppRoles.Manager),
            user.IsInRole(AppRoles.Accountant),
            user.IsInRole(AppRoles.Administrator));
    }

    /// <summary>Actions with one's OWN expenses need a linked and active employee, otherwise a 403.</summary>
    public static async Task<CurrentEmployee> RequireEmployeeAsync(this ICurrentUser user, CancellationToken ct)
    {
        var employee = await user.GetEmployeeAsync(ct)
            ?? throw new ForbiddenException("The account is not linked to an employee yet. Ask your administrator.");
        if (!employee.IsActive)
        {
            throw new ForbiddenException("The employee is deactivated.");
        }

        return employee;
    }
}

/// <summary>Who sees what and who may approve it: all access rules in one place.</summary>
public static class ExpenseAccess
{
    /// <summary>
    /// What each role sees: the accountant everything; a manager their own, their team's and those of employees without a manager;
    /// others only their own. Somebody else's expense is a 404 and not a 403, so that it is not revealed. The database filters it.
    /// </summary>
    public static IQueryable<Expense> VisibleTo(this IQueryable<Expense> query, Viewer viewer)
    {
        if (viewer.IsAccountant)
        {
            return query;
        }

        if (viewer.EmployeeId is not int me)
        {
            return query.Where(_ => false); // not signed in or inactive: sees nothing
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
    /// Is the expense one that this manager may approve (the same as VisibleTo, but in memory)?
    /// </summary>
    public static bool IsInApproverScope(Expense expense, Viewer viewer) =>
        viewer.IsManager &&
        viewer.EmployeeId is int me &&
        expense.EmployeeId != me &&
        (expense.Employee.ManagerId == me ||
         expense.Employee.ManagerId is null ||
         expense.Employee.Manager is { IsActive: false });

    /// <summary>Files are visible to the author, the manager who may approve and the accountant; not to the administrator (privacy).</summary>
    public static bool CanViewReceipts(Expense expense, Viewer viewer) =>
        viewer.EmployeeId == expense.EmployeeId ||
        IsInApproverScope(expense, viewer) ||
        viewer.IsAccountant;
}

internal static class Paging
{
    public const int DefaultPageSize = 50;
    public const int MaxPageSize = 100;

    // An upper limit, so that (page − 1) × size does not overflow int if somebody types ?page=2147483647
    public const int MaxPage = 100_000;

    public static (int Page, int Size) Normalize(int page, int size) =>
        (Math.Clamp(page, 1, MaxPage), size is < 1 or > MaxPageSize ? DefaultPageSize : size);
}

/// <summary>Checks roles in the service (the API checks the same: defence in depth).</summary>
public static class RoleExtensions
{
    /// <summary>Requires one of the roles and an active employee, otherwise a 403.</summary>
    public static async Task<CurrentEmployee> EnsureRoleAsync(this ICurrentUser user, CancellationToken ct, params string[] roles)
    {
        if (!roles.Any(user.IsInRole))
        {
            throw new ForbiddenException("You are not allowed to do this.");
        }

        return await user.RequireEmployeeAsync(ct);
    }
}

/// <summary>Picks the expenses a manager may approve (LINQ, translated into SQL).</summary>
public static class ApprovalScope
{
    /// <summary>
    /// Expenses of the manager's own team and of employees without an active manager, but never the manager's own.
    /// </summary>
    public static IQueryable<Expense> ApprovableBy(this IQueryable<Expense> query, int managerId) =>
        query.Where(e => e.EmployeeId != managerId &&
            (e.Employee.ManagerId == managerId ||
             e.Employee.ManagerId == null ||
             !e.Employee.Manager!.IsActive));
}

internal static class Transactions
{
    /// <summary>
    /// For "check, then write": in a SERIALIZABLE transaction two requests sent at the same time cannot both find the place free.
    /// After a temporary error of the database the whole work runs again, so it must create its objects itself.
    /// </summary>
    public static async Task<T> InSerializableTransactionAsync<T>(this IAppDbContext db, Func<Task<T>> work, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        var attempt = 0;
        return await strategy.ExecuteAsync(async () =>
        {
            if (attempt++ > 0)
            {
                db.ChangeTracker.Clear();
            }

            await using var transaction = await db.BeginSerializableTransactionAsync(ct);
            var result = await work();
            await transaction.CommitAsync(ct);
            return result;
        });
    }
}

/// <summary>
/// Optimistic concurrency: if somebody has already changed the record, saving is refused with a 409.
/// </summary>
internal static class Concurrency
{
    public const string Message = "Someone else has just changed this expense. Refresh the page.";

    /// <summary>Saves; a 409 if another user has changed the record in the meantime.</summary>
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

    /// <summary>Sets the version the client saw: EF compares it with the current one in the database.</summary>
    public static void UseClientRowVersion(this IAppDbContext db, Expense expense, byte[] rowVersion) =>
        db.Entry(expense).Property(e => e.RowVersion).OriginalValue = rowVersion;
}
