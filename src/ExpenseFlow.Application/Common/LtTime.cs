namespace ExpenseFlow.Application.Common;

/// <summary>
/// DB laikas saugomas UTC, o „šiandien“ skaičiuojama pagal Vilnių: žiemą 22:30 UTC Vilniuje jau kita diena.
/// Laikas imamas iš TimeProvider, kad testuose jį būtų galima sustabdyti.
/// </summary>
public static class LtTime
{
    private static readonly TimeZoneInfo Vilnius = TimeZoneInfo.FindSystemTimeZoneById("Europe/Vilnius");

    /// <summary>Šiandienos data pagal Lietuvos laiką.</summary>
    public static DateOnly Today(TimeProvider time) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(time.GetUtcNow().UtcDateTime, Vilnius));

    /// <summary>Dabartinis laikas UTC – toks rašomas į DB.</summary>
    public static DateTime UtcNow(TimeProvider time) => time.GetUtcNow().UtcDateTime;

    /// <summary>UTC laikas → Lietuvos laikas rodymui žmogui. Duomenų bazėje ir JSON lieka UTC.</summary>
    public static DateTime ToLocal(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Vilnius);

    /// <summary>Lietuvos dienos pradžia (00:00) UTC laiku – audito filtrui „nuo / iki“.</summary>
    public static DateTime StartOfDayUtc(DateOnly day) =>
        TimeZoneInfo.ConvertTimeToUtc(day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified), Vilnius);
}
