using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Išlaidos kūrimo taisyklės, ypač ribinės reikšmės (90 / 91 diena, vidurnaktis).
public class ExpenseCreateTests
{
    // ---- Sėkmė ----

    [Fact]
    public async Task Create_Valid_SavesSubmittedExpenseWithVat()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var result = await world.ExpenseService().CreateAsync(world.Request(amount: 12.10m), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Pateikta, result.Status);
        Assert.Equal(2.10m, result.VatAmount); // PVM apskaičiuotas pagal 21 %
        Assert.Equal(world.Worker.Id, result.EmployeeId); // autorius – prisijungęs, o ne iš užklausos
        Assert.Equal(TestWorld.Now.UtcDateTime, result.CreatedAt); // laiką įrašė sistema
        Assert.True(await world.Db.Expenses.AnyAsync(e => e.Id == result.Id));
    }

    [Fact]
    public async Task Create_WritesAuditEntry()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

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

    // ---- Dublikatas ----

    [Fact]
    public async Task Create_SameVendorDateAndAmount_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        // Kitas čekio numeris, bet ta pati suma, pardavėjas ir diena – tai dublikatas
        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-2"), CancellationToken.None));
    }

    [Fact]
    public async Task Create_SameVendorDateAndReceiptNumber_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        // Kita suma, bet tas pats čekio numeris – irgi dublikatas
        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ExpenseService().CreateAsync(world.Request(amount: 60m, receipt: "CK-1"), CancellationToken.None));
    }

    [Fact]
    public async Task Create_DifferentAmountAndReceipt_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        var second = await world.ExpenseService().CreateAsync(world.Request(amount: 60m, receipt: "CK-2"), CancellationToken.None);

        Assert.True(second.Id > 0);
    }

    [Fact]
    public async Task Create_SameDataByAnotherEmployee_IsNotDuplicate()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Colleague, AppRoles.Darbuotojas);
        await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        // Dublikatas tikrinamas tik to paties darbuotojo išlaidoms: du žmonės gali nusipirkti tą patį degalinėje
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        var result = await world.ExpenseService().CreateAsync(world.Request(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        Assert.Equal(world.Worker.Id, result.EmployeeId);
    }

    // ---- Data ----

    [Fact]
    public async Task Create_FutureDate_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().CreateAsync(world.Request(date: TestWorld.Today.AddDays(1)), CancellationToken.None));

        Assert.Equal("expenseDate", ex.Field); // svetainė klaidą parodys prie datos lauko
    }

    [Fact]
    public async Task Create_Exactly90DaysAgo_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var result = await world.ExpenseService().CreateAsync(world.Request(date: TestWorld.Today.AddDays(-90)), CancellationToken.None);

        Assert.True(result.Id > 0); // 90-oji diena dar tinka
    }

    [Fact]
    public async Task Create_91DaysAgo_Throws() =>
        await AssertRejectsDate(TestWorld.Today.AddDays(-91)); // 91-oji jau per sena

    [Fact]
    public async Task Create_TomorrowInUtcButTodayInLithuania_IsAllowed()
    {
        using var world = new TestWorld();
        // 22:30 UTC = 01:30 kitą dieną Lietuvoje: „šiandien“ jau yra 2026-09-16, nors UTC dar 09-15
        world.Time.SetUtcNow(new DateTimeOffset(2026, 9, 15, 22, 30, 0, TimeSpan.Zero));
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var result = await world.ExpenseService().CreateAsync(world.Request(date: new DateOnly(2026, 9, 16)), CancellationToken.None);

        Assert.True(result.Id > 0);
    }

    [Fact]
    public async Task Create_BeforeHireDate_Throws()
    {
        using var world = new TestWorld();
        world.Worker.HireDate = TestWorld.Today; // darbuotojas įdarbintas šiandien
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await AssertRejectsDate(TestWorld.Today.AddDays(-1), world); // vakar – dar nebuvo įdarbintas
    }

    [Fact]
    public async Task Create_OutsideProjectPeriod_Throws()
    {
        using var world = new TestWorld();
        world.Project.EndDate = TestWorld.Today.AddDays(-10); // projektas jau baigėsi
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await AssertRejectsDate(TestWorld.Today.AddDays(-1), world);
    }

    // ---- Aktyvumas ir PVM ----

    [Fact]
    public async Task Create_InactiveVendor_Throws()
    {
        using var world = new TestWorld();
        world.Vendor.IsActive = false;
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(), CancellationToken.None));

        Assert.Equal("vendorId", ex.Field);
    }

    [Fact]
    public async Task Create_InactiveProject_Throws()
    {
        using var world = new TestWorld();
        world.Project.IsActive = false;
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(), CancellationToken.None));

        Assert.Equal("projectId", ex.Field);
    }

    [Theory]
    [InlineData(7)]  // tokio tarifo Lietuvoje nėra
    [InlineData(22)]
    public async Task Create_UnknownVatRate_Throws(int rate)
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(vatRate: rate), CancellationToken.None));
    }

    [Fact]
    public async Task Create_RepresentationWithoutParticipants_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().CreateAsync(world.Request(category: ExpenseCategory.Reprezentacija), CancellationToken.None));
    }

    [Fact]
    public async Task Create_InvalidExpense_SavesNothing()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(vatRate: 7), CancellationToken.None));

        // Nepavykus patikrai nei išlaidos, nei audito įrašo neturi likti
        Assert.False(await world.Db.Expenses.AnyAsync());
        Assert.False(await world.Db.AuditLogs.AnyAsync());
    }

    // ---- Pagalbinis ----

    private static async Task AssertRejectsDate(DateOnly date, TestWorld? existing = null)
    {
        var world = existing ?? new TestWorld();
        try
        {
            if (existing is null)
            {
                world.LoginAs(world.Worker, AppRoles.Darbuotojas);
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
