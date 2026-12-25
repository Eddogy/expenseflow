namespace ExpenseFlow.Application.Services;

public interface IDashboardService
{
    Task<DashboardDto> GetAsync(CancellationToken ct);
}

/// <summary>
/// The home page. The tasks and the menu numbers are counted in one place, so they match everywhere.
/// Each role gets only its own part (the others are null).
/// </summary>
public sealed class DashboardService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IUserDirectory users,
    IApprovalService approvals,
    IPaymentService payments,
    ICompanyService companies,
    TimeProvider time) : IDashboardService
{
    /// <summary>The longest list of "Needs your attention" (the menu numbers count everything).</summary>
    private const int AttentionLimit = 50;

    /// <summary>How many of the latest events the home page tells.</summary>
    private const int NewsLimit = 5;

    public async Task<DashboardDto> GetAsync(CancellationToken ct)
    {
        var employee = await currentUser.GetEmployeeAsync(ct);
        // Roles work only for a linked active employee
        var viewer = await currentUser.GetViewerAsync(ct);
        var today = LtTime.Today(time);

        IReadOnlyList<StatusTotal> myExpenses = [];
        IReadOnlyList<ExpenseNewsDto> news = [];
        var attention = new List<AttentionItemDto>();
        var toFixCount = 0;

        // One's own expenses: for everyone who has an employee card
        if (viewer.EmployeeId is int me)
        {
            var totals = await db.Expenses.AsNoTracking()
                .Where(e => e.EmployeeId == me)
                .GroupBy(e => e.Status)
                .Select(g => new { Status = g.Key, Count = g.Count(), Sum = g.Sum(e => e.CompanyCard ? 0m : e.Amount) }) // own money only
                .ToListAsync(ct);
            myExpenses = Enum.GetValues<ExpenseStatus>()
                .Select(s => totals.FirstOrDefault(t => t.Status == s) is { } t ? new StatusTotal(s, t.Count, t.Sum) : new StatusTotal(s, 0, 0m))
                .ToList();

            news = await NewsAsync(me, ct);

            var toFix = await MyToFixAsync(me, ct);
            toFixCount = toFix.Count;
            attention.AddRange(toFix);
        }

        // Manager: the queue that waits for a decision
        ManagerDashboard? manager = null;
        var approvalCount = 0;
        if (viewer is { IsManager: true, EmployeeId: int managerId })
        {
            var queue = await approvals.GetQueueAsync(ct);
            var mineToDecide = queue.Where(q => !q.WaitsForAnswer).ToList();
            approvalCount = mineToDecide.Count;
            attention.AddRange(mineToDecide.OrderByDescending(q => q.Reminded || q.Answer is not null).Take(AttentionLimit).Select(q => new AttentionItemDto(
                $"a{q.Id}", $"/approvals/{q.Id}", $"#{q.Id}", $"{q.EmployeeName} · {q.VendorName}", q.Amount,
                q.Answer is not null ? Texts.Get("Answered: \"{0}\"", q.Answer)
                    : q.Reminded ? Texts.Get("Reminds you: waiting since {0}", Day(q.WaitingSince))
                    : Texts.Get("Waiting for a decision since {0}", Day(q.WaitingSince)))));

            var subordinates = db.Expenses.Where(e => e.Employee.ManagerId == managerId);
            manager = new ManagerDashboard(approvalCount, mineToDecide.Count(q => q.Warnings.Count > 0), await MonthsAsync(subordinates, today, ct));
        }

        // Accountant: what waits for payment and how much has been paid
        AccountantDashboard? accountant = null;
        var paymentCount = 0;
        if (viewer is { IsAccountant: true, EmployeeId: int accountantId })
        {
            var paid = await db.Expenses.AsNoTracking().Where(e => e.Status == ExpenseStatus.Paid && !e.CompanyCard)
                .GroupBy(_ => 1).Select(g => new { Count = g.Count(), Sum = g.Sum(e => e.Amount) }).SingleOrDefaultAsync(ct);

            // Accountants do not pay their own expenses or the ones they approved
            var payable = await db.Expenses.AsNoTracking()
                .Where(e => e.Status == ExpenseStatus.Approved && e.TransferSentAt == null && e.EmployeeId != accountantId)
                .Select(e => new
                {
                    e.Id,
                    EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                    VendorName = ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode),
                    e.Amount,
                    Last = e.Approvals
                        .Where(a => a.Decision == ApprovalDecision.Approved)
                        .OrderByDescending(a => a.DecidedAt)
                        .Select(a => new { a.ApproverId, a.DecidedAt })
                        .FirstOrDefault(),
                })
                .ToListAsync(ct);
            var mine = payable
                .Where(p => p.Last?.ApproverId != accountantId)
                .OrderBy(p => p.Last?.DecidedAt).ThenBy(p => p.Id)
                .ToList();
            paymentCount = mine.Count;
            attention.AddRange(mine.Take(AttentionLimit).Select(p => new AttentionItemDto(
                $"p{p.Id}", $"/expenses/{p.Id}", $"#{p.Id}", $"{p.EmployeeName} · {p.VendorName}", p.Amount,
                Texts.Get("Approved on {0}, waiting for payment", Day(p.Last?.DecidedAt)))));

            // Only those the accountant can pay, so that the number matches the menu
            accountant = new AccountantDashboard(
                mine.Count, mine.Sum(p => p.Amount), paid?.Count ?? 0, paid?.Sum ?? 0m,
                await MonthsAsync(db.Expenses, today, ct));
        }

        // The director (a manager without a manager) pays the accountants' expenses
        if (!viewer.IsAccountant && viewer is { IsManager: true, EmployeeId: int directorId } &&
            await db.Employees.AnyAsync(e => e.Id == directorId && e.ManagerId == null, ct))
        {
            var toPay = (await payments.GetApprovedAsync(ct)).Where(p => p.CanPay).ToList();
            paymentCount = toPay.Count;
            attention.AddRange(toPay.Take(AttentionLimit).Select(p => new AttentionItemDto(
                $"p{p.Id}", "/payments", $"#{p.Id}", $"{p.EmployeeName} · {p.VendorName}", p.Amount,
                Texts.Get("An accountant's expense is waiting for you to pay it"))));
        }

        // Administrator: the system and the accounts waiting for activation
        AdminDashboard? admin = null;
        var pendingCount = 0;
        if (viewer.IsAdmin)
        {
            var pending = await users.ListPendingAccountsAsync(ct);
            pendingCount = pending.Count;
            var emails = pending.Select(p => p.Email.ToLower()).ToList();
            var known = await db.Employees.AsNoTracking()
                .Where(e => emails.Contains(e.Email.ToLower()))
                .Select(e => new { Email = e.Email.ToLower(), e.Id })
                .ToDictionaryAsync(e => e.Email, e => e.Id, ct);
            // The key starts with "u": an account Id is a GUID and could start with the letter of another kind of task
            attention.AddRange(pending.Take(AttentionLimit).Select(p => known.TryGetValue(p.Email.ToLower(), out var personId)
                ? new AttentionItemDto($"u{p.Id}", $"/employees/{personId}", p.Email, Texts.Get("New account"), null,
                    Texts.Get("The employee record is found: choose the roles and activate"))
                : new AttentionItemDto($"u{p.Id}", "/employees", p.Email, Texts.Get("New account"), null,
                    Texts.Get("Create an employee record with this email, then activate"))));

            var people = await db.Employees.CountAsync(e => e.IsActive, ct);
            admin = new AdminDashboard(people, await users.CountNotJoinedAsync(ct), pendingCount, await SetupStepsAsync(people, ct));
        }

        return new DashboardDto(
            employee?.FullName ?? currentUser.Email ?? string.Empty,
            myExpenses,
            news,
            attention,
            new MenuCounts(toFixCount, approvalCount, paymentCount, pendingCount),
            manager,
            accountant,
            admin);
    }

    /// <summary>
    /// The latest things others did with one's own expenses. Three short questions to the database and not one long:
    /// a decision, a question and a payment are kept in different tables.
    /// </summary>
    private async Task<IReadOnlyList<ExpenseNewsDto>> NewsAsync(int me, CancellationToken ct)
    {
        var decisions = await db.Approvals.AsNoTracking()
            .Where(a => a.Expense.EmployeeId == me)
            .OrderByDescending(a => a.DecidedAt)
            .Take(NewsLimit)
            .Select(a => new ExpenseNewsDto(
                a.ExpenseId, ExpenseTitle.Of(a.Expense.Vendor!.Name, a.Expense.Trip!.CountryCode), a.Expense.Amount,
                a.Decision == ApprovalDecision.Approved ? ExpenseNewsKind.Approved : ExpenseNewsKind.Rejected,
                a.Approver.FirstName + " " + a.Approver.LastName, a.Comment, a.DecidedAt))
            .ToListAsync(ct);

        var questions = await db.ExpenseMessages.AsNoTracking()
            .Where(m => m.Expense.EmployeeId == me && m.Kind == MessageKind.Question)
            .OrderByDescending(m => m.SentAt)
            .Take(NewsLimit)
            .Select(m => new ExpenseNewsDto(
                m.ExpenseId, ExpenseTitle.Of(m.Expense.Vendor!.Name, m.Expense.Trip!.CountryCode), m.Expense.Amount,
                ExpenseNewsKind.Question, m.Author.FirstName + " " + m.Author.LastName, m.Text, m.SentAt))
            .ToListAsync(ct);

        // What the company's card paid for is finished by the approval: nobody sends money
        var payments = await db.Expenses.AsNoTracking()
            .Where(e => e.EmployeeId == me && e.PaidAt != null && e.PaidById != null && !e.CompanyCard)
            .OrderByDescending(e => e.PaidAt)
            .Take(NewsLimit)
            .Select(e => new ExpenseNewsDto(
                e.Id, ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode), e.Amount,
                ExpenseNewsKind.Paid, e.PaidBy!.FirstName + " " + e.PaidBy.LastName, null, e.PaidAt!.Value))
            .ToListAsync(ct);

        return [.. decisions.Concat(questions).Concat(payments).OrderByDescending(n => n.At).Take(NewsLimit)];
    }

    /// <summary>Null when the company is ready: the list disappears by itself.</summary>
    private async Task<SetupSteps?> SetupStepsAsync(int people, CancellationToken ct)
    {
        var accountants = await users.ListUserIdsInRoleAsync(AppRoles.Accountant, ct);
        var steps = new SetupSteps(
            (await companies.CurrentAsync(ct)).HasAccount,
            people > 1,
            await db.Employees.AnyAsync(e => e.IsActive && e.IdentityUserId != null && accountants.Contains(e.IdentityUserId), ct));
        return steps is { HasCompanyAccount: true, HasPeople: true, HasAccountant: true } ? null : steps;
    }

    /// <summary>
    /// One's own expenses that need work: rejected, or submitted without a document or with a till receipt over the limit.
    /// </summary>
    private async Task<List<AttentionItemDto>> MyToFixAsync(int me, CancellationToken ct)
    {
        var rows = await db.Expenses.AsNoTracking()
            .Where(e => e.EmployeeId == me && (e.Status == ExpenseStatus.Rejected || e.Status == ExpenseStatus.Submitted))
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                VendorName = ExpenseTitle.Of(e.Vendor!.Name, e.Trip!.CountryCode),
                e.Amount,
                e.Status,
                e.DocumentType,
                e.Category,
                ReceiptCount = e.Receipts.Count(),
                LastRejection = e.Approvals
                    .Where(a => a.Decision == ApprovalDecision.Rejected)
                    .OrderByDescending(a => a.DecidedAt)
                    .Select(a => a.Comment)
                    .FirstOrDefault(),
                Question = e.QuestionAskedAt == null ? null : e.Messages
                    .Where(m => m.Kind == MessageKind.Question)
                    .OrderByDescending(m => m.SentAt)
                    .Select(m => m.Text)
                    .FirstOrDefault(),
            })
            .ToListAsync(ct);

        var items = new List<AttentionItemDto>();
        foreach (var r in rows)
        {
            string? reason = null;
            if (r.Status == ExpenseStatus.Rejected)
            {
                reason = string.IsNullOrWhiteSpace(r.LastRejection) ? Texts.Get("Rejected: correct it and submit again") : Texts.Get("Rejected: \"{0}\"", r.LastRejection);
            }
            else if (r.Question is not null)
            {
                reason = Texts.Get("Your manager asks: \"{0}\"", r.Question);
            }
            else if (r.ReceiptCount == 0 && r.Category != ExpenseCategory.PerDiem)
            {
                reason = Texts.Get("Add a document: without it your manager cannot approve");
            }
            else if (CashReceiptRules.IsOverLimit(r.DocumentType, r.Category, r.Amount))
            {
                reason = Texts.Get("Till receipt over {0}: an invoice is needed", Formats.RoundMoney(CashReceiptRules.LimitFor(r.Category)));
            }

            if (reason is not null)
            {
                items.Add(new AttentionItemDto($"f{r.Id}", $"/expenses/{r.Id}", $"#{r.Id}", r.VendorName, r.Amount, reason));
            }
        }

        return items;
    }

    /// <summary>The amounts of the last 6 months, without rejected ones.</summary>
    private static async Task<IReadOnlyList<MonthTotalDto>> MonthsAsync(IQueryable<Expense> source, DateOnly today, CancellationToken ct)
    {
        var first = new DateOnly(today.Year, today.Month, 1).AddMonths(-5);
        var rows = await source.AsNoTracking()
            .Where(e => e.ExpenseDate >= first && e.Status != ExpenseStatus.Rejected)
            .GroupBy(e => new { e.ExpenseDate.Year, e.ExpenseDate.Month, e.Status })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Status, Sum = g.Sum(e => e.Amount) })
            .ToListAsync(ct);

        return Enumerable.Range(0, 6)
            .Select(i => first.AddMonths(i))
            .Select(m => new MonthTotalDto(
                $"{m.Year}-{m.Month:00}",
                rows.Where(r => r.Year == m.Year && r.Month == m.Month && r.Status != ExpenseStatus.Submitted).Sum(r => r.Sum),
                rows.Where(r => r.Year == m.Year && r.Month == m.Month && r.Status == ExpenseStatus.Submitted).Sum(r => r.Sum)))
            .ToList();
    }

    private static string Day(DateTime? utc) => utc is { } t ? LtTime.ToLocal(t).ToString("yyyy-MM-dd") : "–";
}
