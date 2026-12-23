using System.Globalization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Tests.Unit;

// The per diem of Government resolution no. 526: which days are paid in full and which are not.
public class BusinessTripTests
{
    private static BusinessTrip Trip(string from, string to, int rate = 44, int percent = 100, string country = "LV")
    {
        var start = DateTime.Parse(from, CultureInfo.InvariantCulture);
        var end = DateTime.Parse(to, CultureInfo.InvariantCulture);
        return new BusinessTrip(country, DateOnly.FromDateTime(start), TimeOnly.FromDateTime(start), DateOnly.FromDateTime(end), TimeOnly.FromDateTime(end), rate, percent);
    }

    [Theory]
    [InlineData("2026-10-05 07:00", "2026-10-07 19:00", 132)]    // three full days
    [InlineData("2026-10-05 21:30", "2026-10-07 19:00", 96.8)]   // left late: the first day is a fifth, 8.80
    [InlineData("2026-10-05 07:00", "2026-10-07 02:00", 96.8)]   // back at night: the last day is a fifth
    [InlineData("2026-10-05 21:30", "2026-10-07 02:00", 61.6)]   // both
    [InlineData("2026-10-05 20:00", "2026-10-07 04:00", 132)]    // exactly four hours are already a full day
    [InlineData("2026-10-05 20:01", "2026-10-07 04:00", 96.8)]
    [InlineData("2026-10-05 08:00", "2026-10-05 18:00", 44)]     // one day abroad
    [InlineData("2026-10-05 08:00", "2026-10-05 11:30", 8.8)]    // three and a half hours abroad
    public void Total_CountsShortDaysAsAFifth(string from, string to, double expected)
    {
        Assert.Equal((decimal)expected, Trip(from, to).Total);
    }

    [Fact]
    public void Lines_ShowTheCalculation_AndAddUpToTheTotal()
    {
        var trip = Trip("2026-10-05 21:30", "2026-10-08 19:00", rate: 69);

        Assert.Equal([new PerDiemLine(3, 69m, false), new PerDiemLine(1, 13.8m, true)], trip.Lines);
        Assert.Equal(220.8m, trip.Total);
        Assert.Equal(4, trip.Days);
    }

    [Fact]
    public void LowerPercent_IsRoundedPerDay()
    {
        var trip = Trip("2026-10-05 07:00", "2026-10-12 02:00", rate: 69, percent: 65);

        Assert.Equal(44.85m, trip.DailyRate);
        Assert.Equal(8.97m, trip.Lines[1].PerDay);
        Assert.Equal((7 * 44.85m) + 8.97m, trip.Total);
    }

    [Fact]
    public void InLithuania_OneDayIsNotPaid_ButTwoAre()
    {
        Assert.Throws<BusinessRuleException>(() => Trip("2026-10-05 07:00", "2026-10-05 20:00", 28, country: "LT"));
        Assert.Equal(56m, Trip("2026-10-05 07:00", "2026-10-06 20:00", 28, country: "LT").Total);
    }

    [Theory]
    [InlineData("2026-10-05 07:00", "2026-10-04 20:00")] // ends the day before
    [InlineData("2026-10-05 07:00", "2026-10-05 07:00")] // no time at all
    [InlineData("2026-01-01 07:00", "2026-04-01 20:00")] // 91 days
    public void ImpossibleDates_AreRefused(string from, string to)
    {
        Assert.Throws<BusinessRuleException>(() => Trip(from, to));
    }

    // ---- Paying less than the official rate ----

    [Theory]
    [InlineData(PerDiemBasis.Official, 50, 3, 100)]
    [InlineData(PerDiemBasis.CollectiveAgreement, 50, 3, 50)] // any trip
    [InlineData(PerDiemBasis.CompanyPolicy, 65, 6, 100)]      // a company's own rule is not enough for a short trip
    [InlineData(PerDiemBasis.CompanyPolicy, 65, 7, 65)]
    public void Percent_DependsOnTheGroundAndTheLength(PerDiemBasis basis, int percent, int days, int expected)
    {
        Assert.Equal(expected, new PerDiemPolicy(basis, percent).PercentFor(days));
    }

    [Theory]
    [InlineData(PerDiemBasis.CollectiveAgreement, 50, true)]
    [InlineData(PerDiemBasis.CollectiveAgreement, 49, false)]
    [InlineData(PerDiemBasis.CompanyPolicy, 65, true)]
    [InlineData(PerDiemBasis.CompanyPolicy, 64, false)]
    [InlineData(PerDiemBasis.CompanyPolicy, 101, false)]
    [InlineData(PerDiemBasis.Official, 100, true)]
    public void Percent_CannotGoBelowTheLaw(PerDiemBasis basis, int percent, bool allowed)
    {
        Assert.Equal(allowed, new PerDiemPolicy(basis, percent).IsAllowed);
    }

    // ---- The list of rates ----

    [Fact]
    public void Rates_AreTheWholeOfficialList()
    {
        Assert.Equal(150, PerDiemRates.Countries.Count);
        Assert.Equal(150, PerDiemRates.Countries.Select(c => c.Code).Distinct().Count());
        Assert.Equal(28, PerDiemRates.Find("LT")!.Rate);
        Assert.Equal(62, PerDiemRates.Find("DE")!.Rate);
        Assert.Equal(82, PerDiemRates.Find("US-NY")!.Rate); // New York has its own rate
        Assert.Equal(33, PerDiemRates.Find("XX")!.Rate);    // any country that is not in the list
        Assert.All(PerDiemRates.Countries, c => Assert.InRange(c.Rate, 28, 87));
        Assert.Null(PerDiemRates.Find("ZZ"));
    }
}
