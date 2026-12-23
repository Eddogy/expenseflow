namespace ExpenseFlow.Application.Common;

/// <summary>
/// The database keeps UTC, but "today" is counted in Vilnius: in winter 22:30 UTC is already the next day there.
/// Time comes from TimeProvider, so that tests can stop it.
/// </summary>
public static class LtTime
{
    private static readonly TimeZoneInfo Vilnius = TimeZoneInfo.FindSystemTimeZoneById("Europe/Vilnius");

    /// <summary>Today's date in Lithuania.</summary>
    public static DateOnly Today(TimeProvider time) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(time.GetUtcNow().UtcDateTime, Vilnius));

    /// <summary>The current time in UTC, as it is written to the database.</summary>
    public static DateTime UtcNow(TimeProvider time) => time.GetUtcNow().UtcDateTime;

    /// <summary>UTC → Lithuanian time for people to read. The database and JSON stay in UTC.</summary>
    public static DateTime ToLocal(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Vilnius);

    /// <summary>The start of a Lithuanian day (00:00) in UTC, for the "from / to" filter of the audit log.</summary>
    public static DateTime StartOfDayUtc(DateOnly day) =>
        TimeZoneInfo.ConvertTimeToUtc(day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified), Vilnius);
}
