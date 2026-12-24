namespace ExpenseFlow.Application.Services;

public interface IWaitingTimeService
{
    Task<WaitingTimesDto> GetAsync(CancellationToken ct);
}

/// <summary>
/// How long the money usually takes to come back, and on which step it waits. Not a part of the home page, because that one is
/// asked for every minute, and these numbers change slowly.
/// </summary>
public sealed class WaitingTimeService(IAppDbContext db, ICurrentUser currentUser, TimeProvider time) : IWaitingTimeService
{
    /// <summary>From fewer expenses "usually" would be a guess, and in a small company it would point at one person.</summary>
    private const int Enough = 5;

    private const int Latest = 100;
    private const int Days = 90;

    public async Task<WaitingTimesDto> GetAsync(CancellationToken ct)
    {
        var viewer = await currentUser.GetViewerAsync(ct);
        var since = LtTime.UtcNow(time).AddDays(-Days);

        var paid = await db.Expenses.AsNoTracking()
            .Where(e => e.Status == ExpenseStatus.Paid && !e.CompanyCard && e.PaidAt >= since)
            .OrderByDescending(e => e.PaidAt)
            .Take(Latest)
            .Select(e => new
            {
                e.CreatedAt,
                SubmittedAt = e.SubmittedAt ?? e.CreatedAt, // the last time: the days of a correction are not the manager's
                ApprovedAt = e.Approvals.Where(a => a.Decision == ApprovalDecision.Approved).Max(a => (DateTime?)a.DecidedAt),
                e.PaidAt,
            })
            .ToListAsync(ct);

        int? mine = null;
        if (viewer is { IsManager: true, EmployeeId: int me })
        {
            var decided = await db.Expenses.AsNoTracking()
                .Where(e => e.Approvals.Any(a => a.ApproverId == me && a.Decision == ApprovalDecision.Approved && a.DecidedAt >= since))
                .OrderByDescending(e => e.Id)
                .Take(Latest)
                .Select(e => new
                {
                    SubmittedAt = e.SubmittedAt ?? e.CreatedAt,
                    ApprovedAt = e.Approvals.Where(a => a.ApproverId == me && a.Decision == ApprovalDecision.Approved).Max(a => (DateTime?)a.DecidedAt),
                })
                .ToListAsync(ct);
            mine = Usual(decided.Select(d => DaysBetween(d.SubmittedAt, d.ApprovedAt)));
        }

        return new WaitingTimesDto(
            Usual(paid.Select(p => DaysBetween(p.CreatedAt, p.PaidAt))),
            Usual(paid.Select(p => DaysBetween(p.SubmittedAt, p.ApprovedAt))),
            Usual(paid.Select(p => DaysBetween(p.ApprovedAt, p.PaidAt))),
            mine);
    }

    /// <summary>The middle value: one expense forgotten for a month does not change what is usual, as it would change an average.</summary>
    private static int? Usual(IEnumerable<int?> days)
    {
        var sorted = days.OfType<int>().Order().ToList();
        return sorted.Count < Enough ? null : sorted[sorted.Count / 2];
    }

    /// <summary>Days as people count them: handed in on Monday evening and decided on Tuesday morning is one day.</summary>
    private static int? DaysBetween(DateTime? from, DateTime? to) =>
        from is { } start && to is { } end && end >= start
            ? DateOnly.FromDateTime(LtTime.ToLocal(end)).DayNumber - DateOnly.FromDateTime(LtTime.ToLocal(start)).DayNumber
            : null;
}
