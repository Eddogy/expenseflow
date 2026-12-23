using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace ExpenseFlow.Infrastructure.Persistence;

/// <summary>
/// The datetime2 type of the database does not know time zones, so it holds only UTC.
/// Writing: local time is converted to UTC, and time without a zone is an error (better an error than a silently wrong time).
/// Reading: the value is marked as UTC, so JSON gets a "Z" and the browser shows the right Lithuanian time.
/// </summary>
public sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
    value => ToUtc(value),
    value => DateTime.SpecifyKind(value, DateTimeKind.Utc))
{
    public static DateTime ToUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => throw new InvalidOperationException(
            $"The time {value:O} has no time zone. Only UTC is stored: use TimeProvider."),
    };
}
