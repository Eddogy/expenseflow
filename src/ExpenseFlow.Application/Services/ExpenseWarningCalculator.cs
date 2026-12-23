namespace ExpenseFlow.Application.Services;

/// <summary>The data of an expense that the warnings need (only these fields, not the whole entity).</summary>
public sealed record WarningSubject(
    int Id,
    int EmployeeId,
    int VendorId,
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
        var vendorIds = items.Select(i => i.VendorId).Distinct().ToList();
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
                if (total > project.BudgetLimit)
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

            if (list.Count > 0)
            {
                result[item.Id] = list;
            }
        }

        return result;
    }
}
