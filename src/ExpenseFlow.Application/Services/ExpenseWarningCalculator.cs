namespace ExpenseFlow.Application.Services;

/// <summary>Išlaidos duomenys, reikalingi įspėjimams apskaičiuoti (tik tie laukai, ne visa esybė).</summary>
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
    ExpenseStatus Status);

/// <summary>
/// Įspėjimai vadovui ir buhalteriui: galimas dublikatas (kito darbuotojo), viršytas projekto biudžetas, kasos kvitas virš ribos.
/// Jie NETRUKDO veiksmui: sistema atkreipia dėmesį, o sprendžia žmogus. Skaičiuojama iš karto visam sąrašui (kelios
/// užklausos), o ne po užklausą kiekvienai eilutei: kitaip 50 eilučių būtų 150 užklausų į duomenų bazę.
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

        // Galimi dublikatai: visos išlaidos su tais pačiais pardavėjais ir datomis (viena užklausa visam sąrašui)
        var vendorIds = items.Select(i => i.VendorId).Distinct().ToList();
        var dates = items.Select(i => i.ExpenseDate).Distinct().ToList();
        var candidates = await db.Expenses.AsNoTracking()
            .Where(e => vendorIds.Contains(e.VendorId) && dates.Contains(e.ExpenseDate))
            .Select(e => new { e.Id, e.EmployeeId, e.VendorId, e.ExpenseDate, e.Amount, e.ReceiptNumber })
            .ToListAsync(ct);

        // Biudžetas: jau PATVIRTINTŲ ir APMOKĖTŲ išlaidų suma pagal projektą (GroupBy + Sum = SQL GROUP BY)
        var projectIds = items.Where(i => i.Status == ExpenseStatus.Pateikta).Select(i => i.ProjectId).Distinct().ToList();
        var used = await db.Expenses.AsNoTracking()
            .Where(e => projectIds.Contains(e.ProjectId) &&
                (e.Status == ExpenseStatus.Patvirtinta || e.Status == ExpenseStatus.Apmoketa))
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

            // Kito darbuotojo išlaida su tuo pačiu pardavėju ir data, kai sutampa suma arba čekio Nr.
            var duplicates = candidates
                .Where(c => c.Id != item.Id && c.EmployeeId != item.EmployeeId &&
                    c.VendorId == item.VendorId && c.ExpenseDate == item.ExpenseDate &&
                    (c.Amount == item.Amount || c.ReceiptNumber == item.ReceiptNumber))
                .Select(c => c.Id)
                .ToList();
            if (duplicates.Count > 0)
            {
                list.Add(new WarningDto(WarningCode.PossibleDuplicate, $"Galimas dublikatas: Nr. {string.Join(", ", duplicates)}"));
            }

            // Biudžetas tikrinamas tik dar nepatvirtintoms: jau patvirtinta į „panaudota“ įskaičiuota
            if (item.Status == ExpenseStatus.Pateikta && budgets.TryGetValue(item.ProjectId, out var project))
            {
                var total = used.GetValueOrDefault(item.ProjectId) + item.Amount;
                if (total > project.BudgetLimit)
                {
                    list.Add(new WarningDto(WarningCode.BudgetExceeded,
                        $"Viršytas projekto {project.Code} biudžetas: {Formats.Money(total)} iš {Formats.Money(project.BudgetLimit)}"));
                }
            }

            if (CashReceiptRules.IsOverLimit(item.DocumentType, item.Category, item.Amount))
            {
                list.Add(new WarningDto(WarningCode.CashReceiptOverLimit,
                    $"Kvitas virš {CashReceiptRules.LimitFor(item.Category):0} €"));
            }

            if (list.Count > 0)
            {
                result[item.Id] = list;
            }
        }

        return result;
    }
}
