namespace ExpenseFlow.Application.Entities;

/// <summary>Some days of a trip that are paid the same. IsShort: less than four hours, so only a fifth of the rate.</summary>
public sealed record PerDiemLine(int Days, decimal PerDay, bool IsShort)
{
    public decimal Amount => Days * PerDay;
}

/// <summary>
/// The trip behind a per diem. It never changes: a corrected trip is a new object, so the amount and the days cannot drift apart.
/// The rules come from Government resolution no. 526.
/// </summary>
public class BusinessTrip
{
    public const int MaxDays = 90;

    private static readonly TimeSpan ShortDay = TimeSpan.FromHours(4);
    private const decimal ShortDayShare = 0.20m;

    // For Entity Framework
    private BusinessTrip()
    {
    }

    public BusinessTrip(string countryCode, DateOnly from, TimeOnly leftAt, DateOnly to, TimeOnly backAt, int officialRate, int percent)
    {
        if (to < from || (to == from && backAt <= leftAt))
        {
            throw new BusinessRuleException("The trip cannot end before it starts.", "to");
        }

        CountryCode = countryCode;
        From = from;
        LeftAt = leftAt;
        To = to;
        BackAt = backAt;
        OfficialRate = officialRate;
        Percent = percent;

        if (Days > MaxDays)
        {
            throw new BusinessRuleException(new("A trip can be up to {0} days long.", MaxDays), "to");
        }

        if (countryCode == PerDiemRates.Home && Days == 1)
        {
            throw new BusinessRuleException("In Lithuania a per diem is paid only for a trip longer than one day.", "to");
        }
    }

    public int ExpenseId { get; private set; }
    public string CountryCode { get; private set; } = string.Empty;
    public DateOnly From { get; private set; }
    public TimeOnly LeftAt { get; private set; }
    public DateOnly To { get; private set; }
    public TimeOnly BackAt { get; private set; }

    /// <summary>The official rate and the part of it the company pays, both as they were when the trip was submitted.</summary>
    public int OfficialRate { get; private set; }
    public int Percent { get; private set; }

    public int Days => To.DayNumber - From.DayNumber + 1;

    public decimal DailyRate => Round(OfficialRate * Percent / 100m);

    public decimal Total => Lines.Sum(l => l.Amount);

    public IReadOnlyList<PerDiemLine> Lines
    {
        get
        {
            var shortDays = ShortDays;
            var lines = new List<PerDiemLine>();
            if (Days > shortDays)
            {
                lines.Add(new(Days - shortDays, DailyRate, IsShort: false));
            }

            if (shortDays > 0)
            {
                lines.Add(new(shortDays, Round(DailyRate * ShortDayShare), IsShort: true));
            }

            return lines;
        }
    }

    /// <summary>Only the first and the last day can be short: leaving at 21:30 or coming back at 02:00.</summary>
    private int ShortDays
    {
        get
        {
            if (Days == 1)
            {
                return BackAt - LeftAt < ShortDay ? 1 : 0;
            }

            var first = TimeSpan.FromDays(1) - LeftAt.ToTimeSpan() < ShortDay;
            var last = BackAt.ToTimeSpan() < ShortDay;
            return (first ? 1 : 0) + (last ? 1 : 0);
        }
    }

    public bool Shares(DateOnly from, DateOnly to) => From <= to && To >= from;

    private static decimal Round(decimal amount) => decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
}
