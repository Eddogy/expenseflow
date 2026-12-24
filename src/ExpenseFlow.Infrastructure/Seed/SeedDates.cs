namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Moves the demo data to the present. Dates in the JSON file are fixed, so after a few months no expense could be edited
/// (only those not older than 90 days can be) and this month's report would be empty. Everything moves by the same number of whole weeks:
/// the order of events stays the same and nobody buys office supplies on a Sunday.
/// </summary>
public static class SeedDates
{
    /// <summary>The newest expense ends up 3–9 days old.</summary>
    public const int NewestExpenseMinAgeDays = 3;

    public static int ShiftDays(SeedData data, DateOnly today)
    {
        if (data.Expenses.Count == 0)
        {
            return 0;
        }

        var days = today.DayNumber - NewestExpenseMinAgeDays - data.Expenses.Max(e => e.ExpenseDate).DayNumber;
        return (int)Math.Floor(days / 7d) * 7;
    }

    /// <summary>
    /// Hire dates are facts about people, so they stay. A hire date is moved back only when an expense
    /// would otherwise be older than the employment.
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
            Company = data.Company,
            Employees = [.. data.Employees.Select(e =>
                earliestByEmployee.TryGetValue(e.Id, out var earliest) && e.HireDate > earliest ? e with { HireDate = earliest } : e)],
            Vendors = data.Vendors,
            Registry = data.Registry,
            Projects = [.. data.Projects.Select(p => p with { StartDate = p.StartDate.AddDays(days), EndDate = p.EndDate?.AddDays(days) })],
            Expenses = expenses,
            Trips = [.. data.Trips.Select(t => t with
            {
                From = t.From.AddDays(days),
                To = t.To.AddDays(days),
                CreatedAt = t.CreatedAt.AddDays(days),
                PaidAt = t.PaidAt?.AddDays(days),
            })],
            Receipts = [.. data.Receipts.Select(r => r with { UploadedAt = r.UploadedAt.AddDays(days) })],
            Approvals = [.. data.Approvals.Select(a => a with { DecidedAt = a.DecidedAt.AddDays(days) })],
            Messages = [.. data.Messages.Select(m => m with { SentAt = m.SentAt.AddDays(days) })],
        };
    }
}
