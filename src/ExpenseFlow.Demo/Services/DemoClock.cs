namespace ExpenseFlow.Demo.Services;

/// <summary>
/// The day the demonstration was made; the hours go on as usual. The sample receipts are pictures with dates printed on
/// them, so if the calendar moved on, the dates on paper and on the screen would no longer agree.
/// </summary>
public sealed class DemoClock(DateOnly madeOn) : TimeProvider
{
    private TimeSpan _back = System.GetUtcNow().UtcDateTime.Date - madeOn.ToDateTime(TimeOnly.MinValue);

    public override DateTimeOffset GetUtcNow() => System.GetUtcNow() - _back;

    /// <summary>For the phone app: people photograph their own receipts there, and one from today must not be "from the future".</summary>
    public void GoOnToToday() => _back = TimeSpan.Zero;
}
