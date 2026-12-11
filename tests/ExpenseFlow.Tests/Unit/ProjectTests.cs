using ExpenseFlow.Application.Entities;

namespace ExpenseFlow.Tests.Unit;

// Projekto laikotarpio taisyklė: išlaidos data turi patekti į projekto datas (imtinai).
public class ProjectTests
{
    private static Project March() => new() { StartDate = new DateOnly(2026, 3, 1), EndDate = new DateOnly(2026, 3, 31) };

    [Theory]
    [InlineData("2026-03-01", true)]  // pirma diena – dar tinka
    [InlineData("2026-03-31", true)]  // paskutinė diena – dar tinka
    [InlineData("2026-02-28", false)] // diena prieš pradžią
    [InlineData("2026-04-01", false)] // diena po pabaigos
    public void Covers_ChecksBothEnds(string date, bool expected) =>
        Assert.Equal(expected, March().Covers(DateOnly.Parse(date)));

    [Fact]
    public void Covers_OpenEndedProject_AcceptsAnyLaterDate()
    {
        // Neterminuotas projektas: EndDate nenurodyta (null), todėl viršutinės ribos nėra
        var project = new Project { StartDate = new DateOnly(2026, 1, 1) };

        Assert.True(project.Covers(new DateOnly(2030, 12, 31)));
        Assert.False(project.Covers(new DateOnly(2025, 12, 31)));
    }
}
