using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace ExpenseFlow.Infrastructure.Persistence;

/// <summary>
/// Duomenų bazės tipas datetime2 nežino laiko juostos, todėl DB'je saugome tik UTC.
/// Rašant: vietinis laikas perskaičiuojamas į UTC, o laikas be juostos – klaida (geriau klaida nei tyliai blogas laikas).
/// Skaitant: reikšmė pažymima kaip UTC, todėl JSON gauna „Z“ ir naršyklė teisingai parodo Lietuvos laiką.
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
            $"Laikas {value:O} be laiko juostos – DB'je saugomas tik UTC. Naudokite TimeProvider."),
    };
}
