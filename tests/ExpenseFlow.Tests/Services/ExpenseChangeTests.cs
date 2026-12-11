using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Taisyti ir trinti gali tik autorius, kol išlaida Pateikta arba Atmesta.
public class ExpenseChangeTests
{
    private static void Reject(TestWorld world, Application.Entities.Expense expense)
    {
        expense.Reject(world.Manager.Id, "Trūksta čekio", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
    }

    // ---- Taisymas ----

    [Fact]
    public async Task Update_OwnSubmittedExpense_ChangesValuesAndWritesAudit()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, receipt: "CK-9"), CancellationToken.None);

        Assert.Equal(70m, result.Amount);
        Assert.Equal(ExpenseStatus.Pateikta, result.Status);
        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.Equal(AuditActions.ExpenseUpdated, entry.Action);
        Assert.Equal("Pakeisti išlaidos duomenys", entry.Details);
    }

    [Fact]
    public async Task Update_RejectedExpense_IsSubmittedAgain()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        Reject(world, expense);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, receipt: "CK-9"), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Pateikta, result.Status); // pataisyta atmesta išlaida vėl keliauja vadovui
        Assert.Equal("Atmesta → Pateikta", (await world.Db.AuditLogs.SingleAsync()).Details);
    }

    [Fact]
    public async Task Update_ApprovedExpense_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // Patvirtintos išlaidos keisti negalima: kitaip būtų galima pakeisti sumą po vadovo sprendimo
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, receipt: "CK-9"), CancellationToken.None));
    }

    [Fact]
    public async Task Update_ColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Colleague);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(), CancellationToken.None));
    }

    [Fact]
    public async Task Update_ByManager_IsForbidden()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        // Vadovas išlaidą mato, bet taisyti negali: tai teisių klausimas (403), ne „nerasta“
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(), CancellationToken.None));
    }

    [Fact]
    public async Task Update_ByManagerWithInvalidData_StillGets403First()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        // Pirma tikrinamos teisės, tik tada laukai, kad klaidos neatskleistų svetimos išlaidos taisyklių
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(date: TestWorld.Today.AddDays(5)), CancellationToken.None));
    }

    [Fact]
    public async Task Update_OldRejectedExpense_KeepingDate_IsAllowed()
    {
        using var world = new TestWorld();
        var oldDate = TestWorld.Today.AddDays(-100); // senesnė nei 90 dienų
        var expense = world.AddExpense(world.Worker, world.Details(date: oldDate));
        Reject(world, expense);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // Datos nekeičiame – 90 dienų riba netaikoma, kitaip pataisyti seną atmestą išlaidą būtų neįmanoma
        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, date: oldDate, receipt: "CK-9"), CancellationToken.None);

        Assert.Equal(70m, result.Amount);
    }

    [Fact]
    public async Task Update_ChangingDateToTooOld_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // Datą keičiame į per seną – riba taikoma
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(date: TestWorld.Today.AddDays(-91)), CancellationToken.None));
    }

    [Fact]
    public async Task Update_IntoDuplicateOfAnotherOwnExpense_IsConflict()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker, world.Details(amount: 50m, receipt: "CK-1"));
        var second = world.AddExpense(world.Worker, world.Details(amount: 60m, receipt: "CK-2"));
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // Antrą išlaidą pakeičiame taip, kad ji sutaptų su pirma
        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ExpenseService().UpdateAsync(second.Id, world.UpdateRequest(amount: 50m, receipt: "CK-3"), CancellationToken.None));
    }

    [Fact]
    public async Task Update_SavingUnchangedData_IsNotDuplicateOfItself()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker, world.Details(amount: 50m, receipt: "CK-1"));
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        // Tie patys duomenys: pati išlaida dublikatu nelaikoma
        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        Assert.Equal(expense.Id, result.Id);
    }

    // ---- Trynimas ----

    [Fact]
    public async Task Delete_OwnSubmittedExpense_RemovesItAndItsFiles()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        Assert.Single(world.Storage.Files);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None);

        Assert.False(await world.Db.Expenses.AnyAsync());
        Assert.False(await world.Db.Receipts.AnyAsync()); // čekių įrašai pašalinti kartu
        Assert.Empty(world.Storage.Files);                // ir patys failai
        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.Equal(AuditActions.ExpenseDeleted, entry.Action);
        Assert.Contains("čekių: 1", entry.Details);
    }

    [Fact]
    public async Task Delete_RejectedExpense_RemovesApprovalsToo()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        Reject(world, expense); // atmetimas sukuria tvirtinimo įrašą
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None);

        Assert.False(await world.Db.Expenses.AnyAsync());
        Assert.False(await world.Db.Approvals.AnyAsync());
    }

    [Fact]
    public async Task Delete_ApprovedExpense_IsRefused_AndKeepsFiles()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None));

        // Patvirtinta išlaida saugoma (apskaita): niekas neištrinta
        Assert.True(await world.Db.Expenses.AnyAsync());
        Assert.Single(world.Storage.Files);
    }

    [Fact]
    public async Task Delete_ColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Colleague);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None));
        Assert.True(await world.Db.Expenses.AnyAsync());
    }

    [Fact]
    public async Task Update_WithStaleRowVersion_IsConflict() // R17: kitas naudotojas išlaidą ką tik pakeitė
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        var stale = world.UpdateRequest(amount: 70m, receipt: "CK-9") with { RowVersion = [9, 9] }; // versija, kurios DB nebeturi

        await Assert.ThrowsAsync<ConflictException>(() => world.ExpenseService().UpdateAsync(expense.Id, stale, CancellationToken.None));
    }
}
