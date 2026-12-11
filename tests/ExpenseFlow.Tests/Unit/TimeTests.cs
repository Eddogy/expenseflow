using System.ComponentModel.DataAnnotations;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Validation;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Unit;

// Lietuvos „šiandien“ pagal UTC laiką, su žiemos ir vasaros laiku.
public class LtTimeTests
{
    private static FakeTimeProvider At(int year, int month, int day, int hour, int minute) =>
        new(new DateTimeOffset(year, month, day, hour, minute, 0, TimeSpan.Zero)); // TimeSpan.Zero = UTC

    [Fact]
    public void Today_WinterLateEvening_IsNextDayInVilnius() =>
        // Žiemą Lietuva = UTC+2: 22:30 UTC jau yra 00:30 kitą dieną
        Assert.Equal(new DateOnly(2026, 1, 16), LtTime.Today(At(2026, 1, 15, 22, 30)));

    [Fact]
    public void Today_SummerEvening_IsNextDayInVilnius() =>
        // Vasarą Lietuva = UTC+3: jau 21:30 UTC yra 00:30 kitą dieną
        Assert.Equal(new DateOnly(2026, 7, 16), LtTime.Today(At(2026, 7, 15, 21, 30)));

    [Fact]
    public void Today_Daytime_IsSameDay() =>
        Assert.Equal(new DateOnly(2026, 1, 15), LtTime.Today(At(2026, 1, 15, 12, 0)));

    [Fact]
    public void ToLocal_AddsTwoHoursInWinter() =>
        Assert.Equal(new DateTime(2026, 1, 15, 14, 0, 0), LtTime.ToLocal(new DateTime(2026, 1, 15, 12, 0, 0, DateTimeKind.Utc)));
}

public class NotInFutureTests
{
    // Atributas laikrodį gauna per IServiceProvider, todėl paduodame netikrą
    private sealed class OneService(TimeProvider time) : IServiceProvider
    {
        public object? GetService(Type serviceType) => serviceType == typeof(TimeProvider) ? time : null;
    }

    private static ValidationResult? Check(DateOnly date)
    {
        // „Dabar“ = 2026-09-15 22:30 UTC, t. y. Lietuvoje jau 2026-09-16 01:30
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 9, 15, 22, 30, 0, TimeSpan.Zero));
        var context = new ValidationContext(new object(), new OneService(time), null);
        return new NotInFutureAttribute().GetValidationResult(date, context);
    }

    [Fact]
    public void Today_InLithuania_IsAccepted() =>
        // 2026-09-16 Lietuvoje jau šiandien, nors UTC dar 15-oji: Lietuvos laikas laimi
        Assert.Equal(ValidationResult.Success, Check(new DateOnly(2026, 9, 16)));

    [Fact]
    public void Tomorrow_IsRejected() =>
        Assert.Equal("Data negali būti ateityje.", Check(new DateOnly(2026, 9, 17))?.ErrorMessage);

    [Fact]
    public void LongPastDate_IsAcceptedHere() =>
        // Senumą (90 dienų) šis atributas netikrina: tai daro servisas
        Assert.Equal(ValidationResult.Success, Check(new DateOnly(2020, 1, 1)));
}
