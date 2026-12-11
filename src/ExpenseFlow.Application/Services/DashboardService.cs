namespace ExpenseFlow.Application.Services;

public interface IDashboardService
{
    Task<DashboardDto> GetAsync(CancellationToken ct);
}

/// <summary>
/// Pradžios puslapis. Darbų sąrašas ir meniu skaičiai skaičiuojami vienoje vietoje, todėl visur sutampa.
/// Kiekvienas vaidmuo gauna tik savo dalį (kitos – null).
/// </summary>
public sealed class DashboardService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IUserDirectory users,
    IApprovalService approvals,
    IPaymentService payments,
    TimeProvider time) : IDashboardService
{
    /// <summary>Daugiausia įrašų „Reikia jūsų dėmesio“ sąraše (meniu skaičiai skaičiuojami iš visų).</summary>
    private const int AttentionLimit = 50;

    public async Task<DashboardDto> GetAsync(CancellationToken ct)
    {
        var employee = await currentUser.GetEmployeeAsync(ct);
        // Vaidmenys galioja tik susietam aktyviam darbuotojui
        var viewer = await currentUser.GetViewerAsync(ct);
        var today = LtTime.Today(time);

        IReadOnlyList<StatusTotal> myExpenses = [];
        IReadOnlyList<ExpenseListItem> recent = [];
        var attention = new List<AttentionItemDto>();
        var toFixCount = 0;

        // Savo išlaidos – visiems, kas turi darbuotojo kortelę
        if (viewer.EmployeeId is int me)
        {
            var totals = await db.Expenses.AsNoTracking()
                .Where(e => e.EmployeeId == me)
                .GroupBy(e => e.Status)
                .Select(g => new { Status = g.Key, Count = g.Count(), Sum = g.Sum(e => e.Amount) })
                .ToListAsync(ct);
            myExpenses = Enum.GetValues<ExpenseStatus>()
                .Select(s => totals.FirstOrDefault(t => t.Status == s) is { } t ? new StatusTotal(s, t.Count, t.Sum) : new StatusTotal(s, 0, 0m))
                .ToList();

            recent = await db.Expenses.AsNoTracking()
                .Where(e => e.EmployeeId == me)
                .OrderByDescending(e => e.CreatedAt).ThenByDescending(e => e.Id)
                .Take(5)
                .Select(e => new ExpenseListItem(
                    e.Id, e.ExpenseDate, e.VendorId, e.Vendor.Name, e.ProjectId, e.Project.Code, e.Project.Name, e.Category,
                    e.Amount, e.VatAmount, e.Status, e.Receipts.Count(), e.Description, e.ReceiptNumber))
                .ToListAsync(ct);

            var toFix = await MyToFixAsync(me, ct);
            toFixCount = toFix.Count;
            attention.AddRange(toFix);
        }

        // Vadovas: eilė, kuri laukia jo sprendimo
        ManagerDashboard? manager = null;
        var approvalCount = 0;
        if (viewer is { IsManager: true, EmployeeId: int managerId })
        {
            var queue = await approvals.GetQueueAsync(ct);
            approvalCount = queue.Count;
            var ids = queue.Select(q => q.Id).ToList();
            var created = await db.Expenses.AsNoTracking()
                .Where(e => ids.Contains(e.Id))
                .Select(e => new { e.Id, e.CreatedAt })
                .ToDictionaryAsync(e => e.Id, e => e.CreatedAt, ct);
            attention.AddRange(queue.Take(AttentionLimit).Select(q => new AttentionItemDto(
                $"a{q.Id}", $"/approvals/{q.Id}", $"#{q.Id}", $"{q.EmployeeName} · {q.VendorName}", q.Amount,
                $"Laukia sprendimo nuo {Day(created.GetValueOrDefault(q.Id))}")));

            var subordinates = db.Expenses.Where(e => e.Employee.ManagerId == managerId);
            manager = new ManagerDashboard(queue.Count, queue.Count(q => q.Warnings.Count > 0), await MonthsAsync(subordinates, today, ct));
        }

        // Buhalteris: kas laukia apmokėjimo ir kiek jau apmokėta
        AccountantDashboard? accountant = null;
        var paymentCount = 0;
        if (viewer is { IsAccountant: true, EmployeeId: int accountantId })
        {
            var paid = await db.Expenses.AsNoTracking().Where(e => e.Status == ExpenseStatus.Apmoketa)
                .GroupBy(_ => 1).Select(g => new { Count = g.Count(), Sum = g.Sum(e => e.Amount) }).FirstOrDefaultAsync(ct);

            // Savo ir paties patvirtintų išlaidų buhalteris neapmoka (R11)
            var payable = await db.Expenses.AsNoTracking()
                .Where(e => e.Status == ExpenseStatus.Patvirtinta && e.EmployeeId != accountantId)
                .Select(e => new
                {
                    e.Id,
                    EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                    VendorName = e.Vendor.Name,
                    e.Amount,
                    Last = e.Approvals
                        .Where(a => a.Decision == ApprovalDecision.Patvirtinta)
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
                $"Patvirtinta {Day(p.Last?.DecidedAt)}, laukia apmokėjimo")));

            // Tik tos, kurias buhalteris gali apmokėti, kad skaičius sutaptų su meniu
            accountant = new AccountantDashboard(
                mine.Count, mine.Sum(p => p.Amount), paid?.Count ?? 0, paid?.Sum ?? 0m,
                await MonthsAsync(db.Expenses, today, ct));
        }

        // Direktorius (vadovas be vadovo) apmoka buhalterių išlaidas (R11)
        if (!viewer.IsAccountant && viewer is { IsManager: true, EmployeeId: int directorId } &&
            await db.Employees.AnyAsync(e => e.Id == directorId && e.ManagerId == null, ct))
        {
            var toPay = (await payments.GetApprovedAsync(ct)).Where(p => p.CanPay).ToList();
            paymentCount = toPay.Count;
            attention.AddRange(toPay.Take(AttentionLimit).Select(p => new AttentionItemDto(
                $"p{p.Id}", "/payments", $"#{p.Id}", $"{p.EmployeeName} · {p.VendorName}", p.Amount,
                "Buhalterio išlaida laukia jūsų apmokėjimo")));
        }

        // Administratorius: sistema ir paskyros, laukiančios aktyvavimo
        AdminDashboard? admin = null;
        var pendingCount = 0;
        if (viewer.IsAdmin)
        {
            var pending = await users.ListPendingAccountsAsync(ct);
            pendingCount = pending.Count;
            var emails = pending.Select(p => p.Email.ToLower()).ToList();
            var known = await db.Employees.AsNoTracking().Where(e => emails.Contains(e.Email.ToLower())).Select(e => e.Email.ToLower()).ToListAsync(ct);
            attention.AddRange(pending.Take(AttentionLimit).Select(p => new AttentionItemDto(
                p.Id, "/admin/users", p.Email, "Nauja paskyra", null,
                known.Contains(p.Email.ToLower())
                    ? "Darbuotojo kortelė rasta – parinkite vaidmenis ir aktyvuokite"
                    : "Sukurkite darbuotojo kortelę su šiuo el. paštu, tada aktyvuokite")));

            admin = new AdminDashboard(
                await db.Employees.CountAsync(e => e.IsActive, ct), await db.Employees.CountAsync(ct),
                await db.Projects.CountAsync(p => p.IsActive, ct), await db.Projects.CountAsync(ct),
                pendingCount);
        }

        return new DashboardDto(
            employee?.FullName ?? currentUser.Email ?? string.Empty,
            myExpenses,
            recent,
            attention,
            new MenuCounts(toFixCount, approvalCount, paymentCount, pendingCount),
            manager,
            accountant,
            admin);
    }

    /// <summary>
    /// Savo išlaidos, kurias reikia sutvarkyti: atmestos arba pateiktos be dokumento ar su kasos kvitu virš ribos.
    /// </summary>
    private async Task<List<AttentionItemDto>> MyToFixAsync(int me, CancellationToken ct)
    {
        var rows = await db.Expenses.AsNoTracking()
            .Where(e => e.EmployeeId == me && (e.Status == ExpenseStatus.Atmesta || e.Status == ExpenseStatus.Pateikta))
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                VendorName = e.Vendor.Name,
                e.Amount,
                e.Status,
                e.DocumentType,
                e.Category,
                ReceiptCount = e.Receipts.Count(),
                LastRejection = e.Approvals
                    .Where(a => a.Decision == ApprovalDecision.Atmesta)
                    .OrderByDescending(a => a.DecidedAt)
                    .Select(a => a.Comment)
                    .FirstOrDefault(),
            })
            .ToListAsync(ct);

        var items = new List<AttentionItemDto>();
        foreach (var r in rows)
        {
            string? reason = null;
            if (r.Status == ExpenseStatus.Atmesta)
            {
                reason = string.IsNullOrWhiteSpace(r.LastRejection) ? "Atmesta – pataisykite ir pateikite iš naujo" : $"Atmesta: „{r.LastRejection}“";
            }
            else if (r.ReceiptCount == 0)
            {
                reason = "Pridėkite dokumentą – be jo vadovas negalės patvirtinti";
            }
            else if (CashReceiptRules.IsOverLimit(r.DocumentType, r.Category, r.Amount))
            {
                reason = $"Kasos kvitas virš {CashReceiptRules.LimitFor(r.Category):0} € – reikia sąskaitos faktūros";
            }

            if (reason is not null)
            {
                items.Add(new AttentionItemDto($"f{r.Id}", $"/expenses/{r.Id}", $"#{r.Id}", r.VendorName, r.Amount, reason));
            }
        }

        return items;
    }

    /// <summary>Paskutinių 6 mėnesių sumos diagramai, be atmestų.</summary>
    private static async Task<IReadOnlyList<MonthTotalDto>> MonthsAsync(IQueryable<Expense> source, DateOnly today, CancellationToken ct)
    {
        var first = new DateOnly(today.Year, today.Month, 1).AddMonths(-5);
        var rows = await source.AsNoTracking()
            .Where(e => e.ExpenseDate >= first && e.Status != ExpenseStatus.Atmesta)
            .GroupBy(e => new { e.ExpenseDate.Year, e.ExpenseDate.Month, e.Status })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Status, Sum = g.Sum(e => e.Amount) })
            .ToListAsync(ct);

        return Enumerable.Range(0, 6)
            .Select(i => first.AddMonths(i))
            .Select(m => new MonthTotalDto(
                $"{m.Year}-{m.Month:00}",
                rows.Where(r => r.Year == m.Year && r.Month == m.Month && r.Status != ExpenseStatus.Pateikta).Sum(r => r.Sum),
                rows.Where(r => r.Year == m.Year && r.Month == m.Month && r.Status == ExpenseStatus.Pateikta).Sum(r => r.Sum)))
            .ToList();
    }

    private static string Day(DateTime? utc) => utc is { } t ? LtTime.ToLocal(t).ToString("yyyy-MM-dd") : "–";
}
