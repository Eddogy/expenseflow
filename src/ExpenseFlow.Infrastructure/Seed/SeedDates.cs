namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Testinių duomenų datų perstūmimas. JSON datos fiksuotos, todėl po kelių mėnesių nė vienos išlaidos nebebūtų galima
/// taisyti (taisyklė R8: ne senesnė nei 90 d.), o einamojo mėnesio ataskaitos būtų tuščios. Todėl visas datas perstumiame
/// vienodai, kad naujausia išlaida būtų prieš 3 dienas. Tarpusavio tvarka nesikeičia, todėl išlaidos lieka projektų
/// laikotarpiuose, o sprendimai – po išlaidų sukūrimo.
/// </summary>
public static class SeedDates
{
    public const int NewestExpenseAgeDays = 3;

    /// <summary>Kiek dienų perstumti, kad naujausia išlaida būtų „šiandien − 3 d.“.</summary>
    public static int ShiftDays(SeedData data, DateOnly today) =>
        data.Expenses.Count == 0
            ? 0
            : today.AddDays(-NewestExpenseAgeDays).DayNumber - data.Expenses.Max(e => e.ExpenseDate).DayNumber;

    /// <summary>
    /// Perstumia išlaidų, sukūrimo, taisymo, sprendimų, apmokėjimų, čekių ir projektų datas. Įdarbinimo data neperstumiama
    /// (tai žmogaus faktas): ji tik paankstinama, jei kitaip išlaida būtų ankstesnė už įdarbinimą (R8).
    /// </summary>
    public static SeedData Shift(SeedData data, DateOnly today)
    {
        var days = ShiftDays(data, today);
        var expenses = data.Expenses
            .Select(e => e with
            {
                ExpenseDate = e.ExpenseDate.AddDays(days),
                CreatedAt = e.CreatedAt.AddDays(days),
                UpdatedAt = e.UpdatedAt?.AddDays(days),
                PaidAt = e.PaidAt?.AddDays(days),
            })
            .ToList();

        var earliestByEmployee = expenses
            .GroupBy(e => e.EmployeeId)
            .ToDictionary(g => g.Key, g => g.Min(e => e.ExpenseDate));

        return new SeedData
        {
            Employees = data.Employees
                .Select(e => earliestByEmployee.TryGetValue(e.Id, out var earliest) && e.HireDate > earliest
                    ? e with { HireDate = earliest }
                    : e)
                .ToList(),
            Vendors = [.. data.Vendors],
            Projects = data.Projects
                .Select(p => p with { StartDate = p.StartDate.AddDays(days), EndDate = p.EndDate?.AddDays(days) })
                .ToList(),
            Expenses = expenses,
            Receipts = data.Receipts
                .Select(r => r with { UploadedAt = r.UploadedAt.AddDays(days), RecognizedDate = r.RecognizedDate?.AddDays(days) })
                .ToList(),
            Approvals = data.Approvals
                .Select(a => a with { DecidedAt = a.DecidedAt.AddDays(days) })
                .ToList(),
        };
    }
}
