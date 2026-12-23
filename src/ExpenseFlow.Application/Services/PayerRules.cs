namespace ExpenseFlow.Application.Services;

/// <summary>Who is paying: an accountant and/or the director (a manager without a manager of their own).</summary>
public sealed record Payer(CurrentEmployee Employee, bool IsAccountant, bool IsDirector)
{
    public int Id => Employee.Id;

    /// <summary>The director may pay what they approved, otherwise nobody could pay the accountant's expense.</summary>
    public bool PaysAccountant => IsDirector && !IsAccountant;
}

/// <summary>Who may pay whom, in one place: the accountant pays everyone, the director only an accountant.</summary>
public sealed class PayerRules(IAppDbContext db, ICurrentUser currentUser, IUserDirectory directory)
{
    public async Task<Payer> RequireAsync(CancellationToken ct)
    {
        // An ordinary manager gets 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant, AppRoles.Manager);
        var isAccountant = currentUser.IsInRole(AppRoles.Accountant);
        var isDirector = currentUser.IsInRole(AppRoles.Manager) &&
            await db.Employees.AnyAsync(e => e.Id == me.Id && e.ManagerId == null, ct);

        return isAccountant || isDirector
            ? new Payer(me, isAccountant, isDirector)
            : throw new ForbiddenException("You are not allowed to do this.");
    }

    public async Task<bool> MayPayAsync(Payer payer, string? authorUserId, CancellationToken ct) =>
        payer.IsAccountant ||
        (payer.IsDirector && authorUserId is not null &&
         await directory.IsInRoleAsync(authorUserId, AppRoles.Accountant, ct));

    public async Task EnsureMayPayAsync(Payer payer, Expense expense, CancellationToken ct)
    {
        if (!await MayPayAsync(payer, expense.Employee.IdentityUserId, ct))
        {
            throw new ForbiddenException("You may not pay this expense.");
        }
    }
}
