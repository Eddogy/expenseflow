using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Seed;

// Testiniai duomenys: ar jų pakanka, ar datos perstumiamos ir ar antras paleidimas nieko nedubliuoja.
public class DbSeederTests
{
    // Sustabdytas laikas, kad testai nepriklausytų nuo tikros datos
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
    public async Task Seed_KeepsIdsFromJson()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        // Darbuotojas Nr. 1 – direktorius, neturi vadovo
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

        // Jei reikia, seederis paankstina įdarbinimo datą (R8)
        var expenses = await db.Expenses.Include(e => e.Employee).ToListAsync();
        Assert.All(expenses, e => Assert.True(e.ExpenseDate >= e.Employee.HireDate));
    }

    [Fact]
    public async Task Seed_KeepsHistoricalStatusesAndPayments()
    {
        await using var db = NewDb();

        await NewSeeder(db).SeedAsync();

        // Duomenyse yra visos keturios būsenos, o apmokėtos išlaidos turi mokėjimo numerį
        var statuses = await db.Expenses.Select(e => e.Status).Distinct().ToListAsync();
        Assert.Equal(4, statuses.Count);
        var paid = await db.Expenses.Where(e => e.Status == ExpenseStatus.Apmoketa).ToListAsync();
        Assert.All(paid, e => Assert.False(string.IsNullOrEmpty(e.PaymentReference)));
    }
}
