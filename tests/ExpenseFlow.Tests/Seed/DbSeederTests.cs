using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Seed;

// Sample data: is there enough of it, are the dates moved, and does a second start duplicate nothing.
public class DbSeederTests
{
    // The time is stopped, so that the tests do not depend on the real date
    private static readonly FakeTimeProvider Time = new(new DateTimeOffset(2026, 11, 24, 9, 0, 0, TimeSpan.Zero));

    private static AppDbContext NewDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning)).Options, Time);

    private static DbSeeder NewSeeder(AppDbContext db) => new(db, Time, NullLogger<DbSeeder>.Instance);

    [Fact]
    public async Task Seed_FillsEveryTableWithAtLeast25Rows()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        Assert.True(await db.Employees.CountAsync() >= 25);
        Assert.True(await db.Vendors.CountAsync() >= 25);
        Assert.True(await db.Projects.CountAsync() >= 25);
        Assert.True(await db.Expenses.CountAsync() >= 25);
        Assert.True(await db.Receipts.CountAsync() >= 25);
        Assert.True(await db.Approvals.CountAsync() >= 25);
    }

    [Fact]
    public async Task Seed_Twice_DoesNotDuplicate()
    {
        await using var db = NewDb();
        var seeder = NewSeeder(db);

        await seeder.SeedAsync();
        var first = await db.Expenses.CountAsync();
        await seeder.SeedAsync();

        Assert.Equal(first, await db.Expenses.CountAsync());
    }

    [Fact]
    public async Task Seed_HasTripsInDifferentStates_WithAmountsByTheRules()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        var trips = await db.Expenses.Where(e => e.Trip != null).ToListAsync();
        Assert.Equal(3, trips.Select(t => t.Status).Distinct().Count());
        Assert.All(trips, t => Assert.Equal(t.Trip!.Total, t.Amount));
        Assert.Contains(trips, t => t.Trip!.Lines.Any(l => l.IsShort)); // one of them left late in the evening
    }

    // An administrator of the sample company must not open an empty log
    [Fact]
    public async Task History_TellsWhatHasHappenedToEveryExpense_WithTheirPeople()
    {
        await using var db = NewDb();
        await NewSeeder(db).SeedAsync();
        foreach (var person in await db.Employees.ToListAsync())
        {
            person.IdentityUserId = $"account-{person.Id}";
        }

        await SampleHistory.AddAsync(db, CancellationToken.None);
        await db.SaveChangesAsync();
        await SampleHistory.AddAsync(db, CancellationToken.None); // a second time adds nothing

        var log = await db.AuditLogs.ToListAsync();
        var expenses = await db.Expenses.Include(e => e.Approvals).ToListAsync();
        Assert.Equal(expenses.Count, log.Count(a => a.Action == AuditActions.ExpenseCreated));
        Assert.Equal(expenses.Sum(e => e.Approvals.Count), log.Count(a => a.Action is AuditActions.ExpenseApproved or AuditActions.ExpenseRejected));
        Assert.Equal(expenses.Count(e => e.PaidById != null), log.Count(a => a.Action == AuditActions.ExpensePaid));
        Assert.All(log, a => Assert.StartsWith("account-", a.UserId));
        Assert.All(log, a => Assert.True(a.OccurredAt <= Time.GetUtcNow().UtcDateTime));
    }

    [Fact]
    public async Task Seed_KeepsIdsFromJson()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        // Employee no. 1 is the director and has no manager
        var director = await db.Employees.SingleAsync(e => e.Id == 1);
        Assert.Null(director.ManagerId);
    }

    [Fact]
    public async Task Seed_ShiftsDatesByWholeWeeks_NewestExpenseIs3To9DaysOld()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        var today = LtTime.Today(Time);
        var age = today.DayNumber - (await db.Expenses.MaxAsync(e => e.ExpenseDate)).DayNumber;
        Assert.InRange(age, SeedDates.NewestExpenseMinAgeDays, SeedDates.NewestExpenseMinAgeDays + 6);
        Assert.Equal(0, SeedDates.ShiftDays(await SeedData.LoadAsync(), today) % 7);
    }

    [Fact]
    public async Task Seed_NoExpenseIsDatedBeforeItsEmployeeWasHired()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        // If needed, the seeder moves the hire date earlier
        var expenses = await db.Expenses.Include(e => e.Employee).ToListAsync();
        Assert.All(expenses, e => Assert.True(e.ExpenseDate >= e.Employee.HireDate));
    }

    [Fact]
    public async Task Seed_KeepsHistoricalStatusesAndPayments()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        // The data has all four statuses. What was paid back has a payment number; what the company's card paid for has none
        var statuses = await db.Expenses.Select(e => e.Status).Distinct().ToListAsync();
        Assert.Equal(4, statuses.Count);
        var paid = await db.Expenses.Where(e => e.Status == ExpenseStatus.Paid).ToListAsync();
        Assert.Contains(paid, e => e.CompanyCard);
        Assert.All(paid, e => Assert.Equal(e.CompanyCard, string.IsNullOrEmpty(e.PaymentReference)));
        Assert.All(paid, e => Assert.NotNull(e.PaidAt));
    }
}
