using ExpenseFlow.Application.Entities;

namespace ExpenseFlow.Tests.Unit;

// The period of a project: the date of an expense must be within its dates (both included).
public class ProjectTests
{
    private static Project March() => new() { StartDate = new DateOnly(2026, 3, 1), EndDate = new DateOnly(2026, 3, 31) };

    [Theory]
    [InlineData("2026-03-01", true)]  // the first day is still fine
    [InlineData("2026-03-31", true)]  // the last day is still fine
    [InlineData("2026-02-28", false)] // the day before the start
    [InlineData("2026-04-01", false)] // the day after the end
    public void Covers_ChecksBothEnds(string date, bool expected) =>
        Assert.Equal(expected, March().Covers(DateOnly.Parse(date)));

    [Fact]
    public void Covers_OpenEndedProject_AcceptsAnyLaterDate()
    {
        // A project without an end: EndDate is null, so there is no upper limit
        var project = new Project { StartDate = new DateOnly(2026, 1, 1) };

        Assert.True(project.Covers(new DateOnly(2030, 12, 31)));
        Assert.False(project.Covers(new DateOnly(2025, 12, 31)));
    }
}
