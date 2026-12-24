namespace ExpenseFlow.Application.Services;

/// <summary>The rules about the day and the project, the same for a purchase and for a trip.</summary>
public sealed class ExpenseDateRules(IAppDbContext db, TimeProvider time)
{
    /// <summary>An expense cannot be older than 90 days (checked when it is submitted).</summary>
    public const int MaxAgeDays = 90;

    /// <param name="checkMaxAge">False when correcting without a new date, otherwise an expense rejected long ago could not be corrected.</param>
    /// <param name="field">The field of the form that gets the message.</param>
    public async Task CheckAsync(int projectId, DateOnly date, DateOnly? hireDate, bool checkMaxAge, string field, CancellationToken ct)
    {
        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == projectId && p.IsActive, ct)
            ?? throw new BusinessRuleException("Choose an active project.", "projectId");

        // "Today" is Lithuanian
        var today = LtTime.Today(time);
        if (date > today)
        {
            throw new BusinessRuleException("The date cannot be in the future.", field);
        }

        if (checkMaxAge && date < today.AddDays(-MaxAgeDays))
        {
            throw new BusinessRuleException(new("The expense cannot be more than {0} days old.", MaxAgeDays), field);
        }

        if (date < hireDate)
        {
            throw new BusinessRuleException("The date cannot be before the hire date.", field);
        }

        if (!project.Covers(date))
        {
            var end = project.EndDate?.ToString("yyyy-MM-dd") ?? "…";
            throw new BusinessRuleException(new("The date must be within the project period ({0} – {1}).", project.StartDate, end), field);
        }
    }
}
