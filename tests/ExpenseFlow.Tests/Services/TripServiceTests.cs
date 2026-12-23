using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// A per diem goes the same way as any other expense, but its amount comes from the trip.
public class TripServiceTests
{
    private static async Task<ExpenseDetailsDto> SubmitAsync(TestWorld world, Employee who, TripRequest? trip = null)
    {
        world.LoginAs(who, AppRoles.Employee);
        return await world.TripService().CreateAsync(trip ?? world.Trip(), CancellationToken.None);
    }

    [Fact]
    public async Task Submitted_ItIsAnExpenseWithoutVendorVatAndDocument()
    {
        using var world = new TestWorld();
        var created = await SubmitAsync(world, world.Worker);

        Assert.Equal(88m, created.Amount);
        Assert.Equal(0m, created.VatAmount);
        Assert.Null(created.VendorId);
        Assert.Equal("Per diem: Latvia", created.VendorName);
        Assert.Equal(ExpenseCategory.PerDiem, created.Category);
        Assert.Equal(TestWorld.Today.AddDays(-1), created.ExpenseDate); // the day of coming back
        Assert.Equal("PD-20260914", created.ReceiptNumber);
        Assert.Equal(2, created.Trip!.Days);
        Assert.Equal(44, created.Trip.OfficialRate);
    }

    [Fact]
    public async Task Calculation_SavesNothing()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var answer = await world.TripService().CalculateAsync(world.Trip(country: "DE").Dates, CancellationToken.None);

        Assert.Equal(124m, answer.Total);
        Assert.Empty(world.Db.Expenses);
    }

    [Fact]
    public async Task ApprovedWithoutADocument_AndReadyToPay()
    {
        using var world = new TestWorld();
        var created = await SubmitAsync(world, world.Worker);

        world.LoginAs(world.Manager, AppRoles.Manager);
        await world.ApprovalService().ApproveAsync(created.Id, new((string?)null, created.RowVersion), CancellationToken.None);

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var item = Assert.Single(await world.PaymentService().GetApprovedAsync(CancellationToken.None));
        Assert.Equal(88m, item.Amount);
        Assert.Equal("Per diem: Latvia", item.VendorName);
    }

    [Theory]
    [InlineData(-4, -2)] // ends on the day the other one begins: the day would be paid twice
    [InlineData(-1, -1)]
    [InlineData(-10, 0)]
    public async Task DaysOfAnotherTrip_AreAConflict(int from, int to)
    {
        using var world = new TestWorld();
        await SubmitAsync(world, world.Worker);

        await Assert.ThrowsAsync<ConflictException>(() =>
            SubmitAsync(world, world.Worker, world.Trip(TestWorld.Today.AddDays(from), TestWorld.Today.AddDays(to), "PL")));
    }

    [Fact]
    public async Task DaysOfAColleague_AreNotAConflict()
    {
        using var world = new TestWorld();
        await SubmitAsync(world, world.Worker);

        Assert.Equal(88m, (await SubmitAsync(world, world.Colleague)).Amount);
    }

    [Fact]
    public async Task ATripThatHasNotEnded_CannotBeSubmitted()
    {
        using var world = new TestWorld();

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            SubmitAsync(world, world.Worker, world.Trip(to: TestWorld.Today.AddDays(1))));
        Assert.Equal("to", error.Field);
    }

    [Fact]
    public async Task UnknownCountry_IsRefused()
    {
        using var world = new TestWorld();

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => SubmitAsync(world, world.Worker, world.Trip(country: "ZZ")));
        Assert.Equal("countryCode", error.Field);
    }

    [Fact]
    public async Task Corrected_TheAmountIsWorkedOutAgain_AndARejectedOneGoesBackToTheManager()
    {
        using var world = new TestWorld();
        var created = await SubmitAsync(world, world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);
        await world.ApprovalService().RejectAsync(created.Id, new("You were back only on Monday", created.RowVersion), CancellationToken.None);

        world.LoginAs(world.Worker, AppRoles.Employee);
        var corrected = await world.TripService().UpdateAsync(created.Id,
            new(world.Trip(from: TestWorld.Today.AddDays(-3), country: "EE"), created.RowVersion), CancellationToken.None);

        Assert.Equal(141m, corrected.Amount); // 3 × 47
        Assert.Equal(ExpenseStatus.Submitted, corrected.Status);
        Assert.Contains(world.Db.AuditLogs.ToList(), a => a.Action == AuditActions.ExpenseUpdated);
    }

    [Fact]
    public async Task SomebodyElsesTrip_IsNotFound()
    {
        using var world = new TestWorld();
        var created = await SubmitAsync(world, world.Worker);
        world.LoginAs(world.Colleague, AppRoles.Employee);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.TripService().UpdateAsync(created.Id, new(world.Trip(country: "EE"), created.RowVersion), CancellationToken.None));
    }

    [Fact]
    public async Task PerDiem_CannotBeTypedInAsAPurchase_OrChangedIntoOne()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().CreateAsync(world.Request(category: ExpenseCategory.PerDiem), CancellationToken.None));

        var created = await SubmitAsync(world, world.Worker);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().UpdateAsync(created.Id, world.UpdateRequest(), CancellationToken.None));
    }

    [Fact]
    public async Task LowerRates_ApplyOnlyAsTheCompanyHasSetThem()
    {
        using var world = new TestWorld();
        world.Company.PerDiemBasis = PerDiemBasis.CompanyPolicy;
        world.Company.PerDiemPercent = 65;
        world.LoginAs(world.Worker, AppRoles.Employee);

        var week = await world.TripService().CalculateAsync(world.Trip(from: TestWorld.Today.AddDays(-7)).Dates, CancellationToken.None);
        var twoDays = await world.TripService().CalculateAsync(world.Trip().Dates, CancellationToken.None);

        Assert.Equal((7, 65, 200.2m), (week.Days, week.Percent, week.Total));
        Assert.Equal((2, 100, 88m), (twoDays.Days, twoDays.Percent, twoDays.Total));
    }

    // ---- Food paid twice ----

    [Fact]
    public async Task MealOnADayOfTheTrip_BringsAWarningOnBoth()
    {
        using var world = new TestWorld();
        var trip = await SubmitAsync(world, world.Worker);
        var meal = world.AddExpense(world.Worker, world.Details(amount: 12m, category: ExpenseCategory.Meals));
        world.AddExpense(world.Worker, world.Details(amount: 13m, receipt: "CK-3", date: TestWorld.Today.AddDays(-3), category: ExpenseCategory.Meals)); // before the trip
        world.AddExpense(world.Colleague, world.Details(amount: 14m, receipt: "CK-4", category: ExpenseCategory.Meals)); // did not go anywhere
        world.LoginAs(world.Manager, AppRoles.Manager);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        var warned = queue.Where(q => q.Warnings.Any(w => w.Code == WarningCode.MealsOnTrip)).ToList();
        Assert.Equal(new HashSet<int> { meal.Id, trip.Id }, [.. warned.Select(q => q.Id)]);
        Assert.Contains($"no. {meal.Id}", warned.Single(q => q.Id == trip.Id).Warnings.Single().Message);
        Assert.Contains($"no. {trip.Id}", warned.Single(q => q.Id == meal.Id).Warnings.Single().Message);
    }

    [Fact]
    public async Task MyData_TellsWhereThePersonHasBeen()
    {
        using var world = new TestWorld();
        var created = await SubmitAsync(world, world.Worker);

        var trip = Assert.Single((await world.MyDataService().GetAsync(CancellationToken.None)).Trips);
        Assert.Equal((created.Id, "LV"), (trip.ExpenseId, trip.CountryCode));
    }
}
