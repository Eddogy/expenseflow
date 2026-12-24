using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Rules for creating an expense, mainly the edge values (day 90 / 91, midnight).
public class ExpenseCreateTests
{
    // ---- Success ----

    [Fact]
    public async Task Create_Valid_SavesSubmittedExpenseWithVat()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var result = await world.ExpenseService().CreateAsync(world.Request(amount: 12.10m), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Submitted, result.Status);
        Assert.Equal(2.10m, result.VatAmount); // VAT calculated with 21%
        Assert.Equal(world.Worker.Id, result.EmployeeId); // the author is the signed-in person and does not come from the request
        Assert.Equal(TestWorld.Now.UtcDateTime, result.CreatedAt); // the system wrote the time
        Assert.True(await world.Db.Expenses.AnyAsync(e => e.Id == result.Id));
    }

    [Fact]
    public async Task Create_WritesAuditEntry()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var result = await world.ExpenseService().CreateAsync(world.Request(amount: 12.10m), CancellationToken.None);

        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.Equal(AuditActions.ExpenseCreated, entry.Action);
        Assert.Equal(result.Id.ToString(), entry.EntityId);
        Assert.Equal($"user-{world.Worker.Id}", entry.UserId);
    }

    [Fact]
    public async Task Create_WithoutLinkedEmployee_Throws403()
    {
        using var world = new TestWorld();
        world.User.Clear();

        await Assert.ThrowsAsync<ForbiddenException>(() => world.ExpenseService().CreateAsync(world.Request(), CancellationToken.None));
    }

    // ---- Duplicates ----

    [Fact]
    public async Task Create_SameVendorDateAndAmount_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        // Another receipt number, but the same amount, vendor and day: a duplicate
        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-2"), CancellationToken.None));
    }

    [Fact]
    public async Task Create_SameVendorDateAndReceiptNumber_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        // Another amount but the same receipt number: a duplicate too
        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ExpenseService().CreateAsync(world.Request(amount: 60m, receipt: "CK-1"), CancellationToken.None));
    }

    [Fact]
    public async Task Create_DifferentAmountAndReceipt_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        var second = await world.ExpenseService().CreateAsync(world.Request(amount: 60m, receipt: "CK-2"), CancellationToken.None);

        Assert.True(second.Id > 0);
    }

    [Fact]
    public async Task Create_SameDataByAnotherEmployee_IsNotDuplicate()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Colleague, AppRoles.Employee);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        // Duplicates are looked for only among the same employee's expenses: two people can buy the same thing at a petrol station
        world.LoginAs(world.Worker, AppRoles.Employee);
        var result = await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        Assert.Equal(world.Worker.Id, result.EmployeeId);
    }

    // ---- Data ----

    [Fact]
    public async Task Create_FutureDate_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().CreateAsync(world.Request(date: TestWorld.Today.AddDays(1)), CancellationToken.None));

        Assert.Equal("expenseDate", ex.Field); // the website will show the error next to the date
    }

    [Fact]
    public async Task Create_Exactly90DaysAgo_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var result = await world.ExpenseService().CreateAsync(world.Request(date: TestWorld.Today.AddDays(-90)), CancellationToken.None);

        Assert.True(result.Id > 0); // day 90 is still fine
    }

    [Fact]
    public async Task Create_91DaysAgo_Throws() =>
        await AssertRejectsDate(TestWorld.Today.AddDays(-91)); // day 91 is too old

    [Fact]
    public async Task Create_TomorrowInUtcButTodayInLithuania_IsAllowed()
    {
        using var world = new TestWorld();
        // 22:30 UTC = 01:30 of the next day in Lithuania: "today" is already 2026-09-16, although it is still 09-15 in UTC
        world.Time.SetUtcNow(new DateTimeOffset(2026, 9, 15, 22, 30, 0, TimeSpan.Zero));
        world.LoginAs(world.Worker, AppRoles.Employee);

        var result = await world.ExpenseService().CreateAsync(world.Request(date: new DateOnly(2026, 9, 16)), CancellationToken.None);

        Assert.True(result.Id > 0);
    }

    [Fact]
    public async Task Create_BeforeHireDate_Throws()
    {
        using var world = new TestWorld();
        world.Worker.HireDate = TestWorld.Today; // the employee was hired today
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await AssertRejectsDate(TestWorld.Today.AddDays(-1), world); // not hired yet yesterday
    }

    [Fact]
    public async Task Create_OutsideProjectPeriod_Throws()
    {
        using var world = new TestWorld();
        world.Project.EndDate = TestWorld.Today.AddDays(-10); // the project has already ended
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await AssertRejectsDate(TestWorld.Today.AddDays(-1), world);
    }

    // ---- Activity and VAT ----

    [Fact]
    public async Task Create_InactiveVendor_Throws()
    {
        using var world = new TestWorld();
        world.Vendor.IsActive = false;
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(), CancellationToken.None));

        Assert.Equal("vendorId", ex.Field);
    }

    [Fact]
    public async Task Create_InactiveProject_Throws()
    {
        using var world = new TestWorld();
        world.Project.IsActive = false;
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(), CancellationToken.None));

        Assert.Equal("projectId", ex.Field);
    }

    [Theory]
    [InlineData(7)]  // Lithuania has no such rate
    [InlineData(22)]
    public async Task Create_UnknownVatRate_Throws(int rate)
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(vatRate: rate), CancellationToken.None));
    }

    [Fact]
    public async Task Create_RepresentationWithoutParticipants_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().CreateAsync(world.Request(category: ExpenseCategory.ClientEntertainment), CancellationToken.None));
    }

    [Fact]
    public async Task Create_InvalidExpense_SavesNothing()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(vatRate: 7), CancellationToken.None));

        // After a failed check neither the expense nor the audit entry may stay
        Assert.False(await world.Db.Expenses.AnyAsync());
        Assert.False(await world.Db.AuditLogs.AnyAsync());
    }

    // ---- Helpers ----

    private static async Task AssertRejectsDate(DateOnly date, TestWorld? existing = null)
    {
        var world = existing ?? new TestWorld();
        try
        {
            if (existing is null)
            {
                world.LoginAs(world.Worker, AppRoles.Employee);
            }

            var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                world.ExpenseService().CreateAsync(world.Request(date: date), CancellationToken.None));
            Assert.Equal("expenseDate", ex.Field);
        }
        finally
        {
            if (existing is null)
            {
                world.Dispose();
            }
        }
    }
}
