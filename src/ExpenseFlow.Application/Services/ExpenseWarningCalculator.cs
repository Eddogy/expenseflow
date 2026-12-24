namespace ExpenseFlow.Application.Services;

/// <summary>The data of an expense that the warnings need (only these fields, not the whole entity).</summary>
public sealed record WarningSubject(
    int Id,
    int EmployeeId,
    int? VendorId,
    int ProjectId,
    DateOnly ExpenseDate,
    decimal Amount,
    string ReceiptNumber,
    ExpenseCategory Category,
    DocumentType DocumentType,
    ExpenseStatus Status,
    decimal VatAmount,
    bool BuyerNamed,
    bool? VendorRegistered);

/// <summary>
/// Warnings for the manager and the accountant: a possible duplicate (another employee's), a budget exceeded, a till receipt over the limit.
/// They do NOT block the action: the system draws attention, a person decides. They are calculated for the whole list at once
/// (a few queries) and not row by row: otherwise 50 rows would mean 150 queries to the database.
/// </summary>
public sealed class ExpenseWarningCalculator(IAppDbContext db)
{
    public async Task<Dictionary<int, IReadOnlyList<WarningDto>>> ForReviewersAsync(
        IReadOnlyCollection<WarningSubject> items, CancellationToken ct)
    {
        var result = new Dictionary<int, IReadOnlyList<WarningDto>>();
        if (items.Count == 0)
        {
            return result;
        }

        // Possible duplicates: all expenses with the same vendors and dates (one query for the whole list)
        var vendorIds = items.Where(i => i.VendorId != null).Select(i => i.VendorId).Distinct().ToList();
        var dates = items.Select(i => i.ExpenseDate).Distinct().ToList();
        var candidates = await db.Expenses.AsNoTracking()
            .Where(e => vendorIds.Contains(e.VendorId) && dates.Contains(e.ExpenseDate))
            .Select(e => new { e.Id, e.EmployeeId, e.VendorId, e.ExpenseDate, e.Amount, e.ReceiptNumber })
            .ToListAsync(ct);

        // Budget: the total of APPROVED and PAID expenses by project (GroupBy + Sum = SQL GROUP BY)
        var projectIds = items.Where(i => i.Status == ExpenseStatus.Submitted).Select(i => i.ProjectId).Distinct().ToList();
        var used = await db.Expenses.AsNoTracking()
            .Where(e => projectIds.Contains(e.ProjectId) &&
                (e.Status == ExpenseStatus.Approved || e.Status == ExpenseStatus.Paid))
            .GroupBy(e => e.ProjectId)
            .Select(g => new { ProjectId = g.Key, Sum = g.Sum(e => e.Amount) })
            .ToDictionaryAsync(x => x.ProjectId, x => x.Sum, ct);
        var budgets = await db.Projects.AsNoTracking()
            .Where(p => projectIds.Contains(p.Id))
            .Select(p => new { p.Id, p.Code, p.BudgetLimit })
            .ToDictionaryAsync(p => p.Id, ct);

        var trips = await FindTripsAsync(items, ct);
        var meals = await FindMealsAsync(trips.Where(t => items.Any(i => i.Id == t.ExpenseId)).ToList(), ct);

        foreach (var item in items)
        {
            var list = new List<WarningDto>();

            // Another employee's expense with the same vendor and date, and the same amount or receipt no.
            var duplicates = candidates
                .Where(c => c.Id != item.Id && c.EmployeeId != item.EmployeeId &&
                    c.VendorId == item.VendorId && c.ExpenseDate == item.ExpenseDate &&
                    (c.Amount == item.Amount || c.ReceiptNumber == item.ReceiptNumber))
                .Select(c => c.Id)
                .ToList();
            if (duplicates.Count > 0)
            {
                list.Add(new WarningDto(WarningCode.PossibleDuplicate, Texts.Get("Possible duplicate: no. {0}", string.Join(", ", duplicates))));
            }

            // The budget is checked only for expenses not approved yet: an approved one is already in the used part
            if (item.Status == ExpenseStatus.Submitted && budgets.TryGetValue(item.ProjectId, out var project))
            {
                var total = used.GetValueOrDefault(item.ProjectId) + item.Amount;
                if (project.BudgetLimit > 0m && total > project.BudgetLimit) // zero: no limit
                {
                    list.Add(new WarningDto(WarningCode.BudgetExceeded,
                        Texts.Get("Over the budget of project {0}: {1} of {2}", project.Code, total, project.BudgetLimit)));
                }
            }

            if (CashReceiptRules.IsOverLimit(item.DocumentType, item.Category, item.Amount))
            {
                list.Add(new WarningDto(WarningCode.CashReceiptOverLimit,
                    Texts.Get("Till receipt over {0}", Formats.RoundMoney(CashReceiptRules.LimitFor(item.Category)))));
            }

            if (!item.BuyerNamed && CashReceiptRules.CanReplaceInvoice(item.DocumentType, item.Category, item.Amount))
            {
                list.Add(new WarningDto(WarningCode.BuyerNotNamed, Texts.Get("The fuel receipt does not name the company")));
            }

            if (item.VendorRegistered == false && item.VatAmount > 0m)
            {
                list.Add(new WarningDto(WarningCode.VendorNotRegistered, Texts.Get("The vendor is not in the register of VAT payers")));
            }

            // Food paid twice: once by the per diem and once by the receipt
            if (item.Category == ExpenseCategory.PerDiem && trips.Find(t => t.ExpenseId == item.Id) is { } trip)
            {
                var sameDays = meals.Where(m => m.EmployeeId == item.EmployeeId && m.Date >= trip.From && m.Date <= trip.To).Select(m => m.Id).ToList();
                if (sameDays.Count > 0)
                {
                    list.Add(new WarningDto(WarningCode.MealsOnTrip, Texts.Get("Meals of the same days are submitted too: no. {0}", string.Join(", ", sameDays))));
                }
            }
            else if (item.Category == ExpenseCategory.Meals &&
                trips.Find(t => t.EmployeeId == item.EmployeeId && item.ExpenseDate >= t.From && item.ExpenseDate <= t.To) is { } covering)
            {
                list.Add(new WarningDto(WarningCode.MealsOnTrip, Texts.Get("The per diem no. {0} already pays for food on this day", covering.ExpenseId)));
            }

            if (list.Count > 0)
            {
                result[item.Id] = list;
            }
        }

        return result;
    }

    private sealed record TripDays(int ExpenseId, int EmployeeId, DateOnly From, DateOnly To);

    private sealed record Meal(int Id, int EmployeeId, DateOnly Date);

    /// <summary>Trips in the list itself and trips that cover a meal of the list.</summary>
    private async Task<List<TripDays>> FindTripsAsync(IReadOnlyCollection<WarningSubject> items, CancellationToken ct)
    {
        var relevant = items.Where(i => i.Category is ExpenseCategory.PerDiem or ExpenseCategory.Meals).ToList();
        if (relevant.Count == 0)
        {
            return [];
        }

        var people = relevant.Select(i => i.EmployeeId).Distinct().ToList();
        var first = relevant.Min(i => i.ExpenseDate);
        var last = relevant.Max(i => i.ExpenseDate).AddDays(BusinessTrip.MaxDays); // a trip is dated by its end, the meal may be at its start
        return await db.Expenses.AsNoTracking()
            .Where(e => e.Trip != null && e.Status != ExpenseStatus.Rejected && people.Contains(e.EmployeeId) &&
                e.ExpenseDate >= first && e.ExpenseDate <= last)
            .Select(e => new TripDays(e.Id, e.EmployeeId, e.Trip!.From, e.Trip.To))
            .ToListAsync(ct);
    }

    private async Task<List<Meal>> FindMealsAsync(List<TripDays> trips, CancellationToken ct)
    {
        if (trips.Count == 0)
        {
            return [];
        }

        var people = trips.Select(t => t.EmployeeId).Distinct().ToList();
        var first = trips.Min(t => t.From);
        var last = trips.Max(t => t.To);
        return await db.Expenses.AsNoTracking()
            .Where(e => e.Category == ExpenseCategory.Meals && e.Status != ExpenseStatus.Rejected && people.Contains(e.EmployeeId) &&
                e.ExpenseDate >= first && e.ExpenseDate <= last)
            .Select(e => new Meal(e.Id, e.EmployeeId, e.ExpenseDate))
            .ToListAsync(ct);
    }
}
