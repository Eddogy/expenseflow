using System.ComponentModel.DataAnnotations;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Validation;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Unit;

// "Today" in Lithuania from UTC, in winter and summer time.
public class LtTimeTests
{
    private static FakeTimeProvider At(int year, int month, int day, int hour, int minute) =>
        new(new DateTimeOffset(year, month, day, hour, minute, 0, TimeSpan.Zero)); // TimeSpan.Zero = UTC

    [Fact]
    public void Today_WinterLateEvening_IsNextDayInVilnius() =>
        // In winter Lithuania = UTC+2: 22:30 UTC is already 00:30 of the next day
        Assert.Equal(new DateOnly(2026, 1, 16), LtTime.Today(At(2026, 1, 15, 22, 30)));

    [Fact]
    public void Today_SummerEvening_IsNextDayInVilnius() =>
        // In summer Lithuania = UTC+3: 21:30 UTC is already 00:30 of the next day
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
    // The attribute gets the clock through IServiceProvider, so we give it a fake one
    private sealed class OneService(TimeProvider time) : IServiceProvider
    {
        public object? GetService(Type serviceType) => serviceType == typeof(TimeProvider) ? time : null;
    }

    private static ValidationResult? Check(DateOnly date)
    {
        // "Now" = 2026-09-15 22:30 UTC, which is already 2026-09-16 01:30 in Lithuania
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 9, 15, 22, 30, 0, TimeSpan.Zero));
        var context = new ValidationContext(new object(), new OneService(time), null);
        return new NotInFutureAttribute().GetValidationResult(date, context);
    }

    [Fact]
    public void Today_InLithuania_IsAccepted() =>
        // 2026-09-16 is already today in Lithuania, although it is still the 15th in UTC: Lithuanian time wins
        Assert.Equal(ValidationResult.Success, Check(new DateOnly(2026, 9, 16)));

    [Fact]
    public void Tomorrow_IsRejected() =>
        Assert.Equal("The date cannot be in the future.", Check(new DateOnly(2026, 9, 17))?.ErrorMessage);

    [Fact]
    public void LongPastDate_IsAcceptedHere() =>
        // This attribute does not check the age (90 days): the service does
        Assert.Equal(ValidationResult.Success, Check(new DateOnly(2020, 1, 1)));
}
