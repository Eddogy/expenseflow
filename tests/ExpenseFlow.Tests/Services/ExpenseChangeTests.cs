using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Only the author can correct and delete, while the expense is Submitted or Rejected.
public class ExpenseChangeTests
{
    private static void Reject(TestWorld world, Application.Entities.Expense expense)
    {
        expense.Reject(world.Manager.Id, "The receipt is missing", TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
    }

    // ---- Correcting ----

    [Fact]
    public async Task Update_OwnSubmittedExpense_ChangesValuesAndWritesAudit()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Employee);

        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, receipt: "CK-9"), CancellationToken.None);

        Assert.Equal(70m, result.Amount);
        Assert.Equal(ExpenseStatus.Submitted, result.Status);
        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.Equal(AuditActions.ExpenseUpdated, entry.Action);
        Assert.Equal("Amount: €50.00 → €70.00, VAT: €8.68 → €12.15, Document no.: CK-0001 → CK-9", LocalizedText.Read(entry.Details, entry.DetailsArgs));
    }

    [Fact]
    public async Task Update_EverythingChanged_AuditFitsItsColumnAndHasNoNamesOfPeople()
    {
        using var world = new TestWorld();
        var vendor = new Application.Entities.Vendor { Name = new string('ė', 100), VatCode = "LT999999998", CompanyCode = "999999998", City = "Kaunas", IsActive = true };
        world.Vendor.Name = new string('Ž', 100);
        world.Db.Vendors.Add(vendor);
        var expense = world.AddExpense(world.Worker);
        Reject(world, expense);
        world.LoginAs(world.Worker, AppRoles.Employee);
        var request = world.UpdateRequest(amount: 99_999.99m, receipt: new string('9', 30));
        request = request with
        {
            Expense = request.Expense with
            {
                VendorId = vendor.Id,
                ExpenseDate = request.Expense.ExpenseDate.AddDays(-1),
                VatRate = 12,
                VatAmount = null,
                Category = ExpenseCategory.ClientEntertainment,
                DocumentType = DocumentType.VatInvoice,
                Description = "Dinner with Jonas Jonaitis",
                Participants = "Jonas Jonaitis, client",
            },
        };

        await world.ExpenseService().UpdateAsync(expense.Id, request, CancellationToken.None);

        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.InRange(entry.DetailsArgs!.Length, 1, 1000);
        Assert.DoesNotContain("Jonas", entry.DetailsArgs);
        var english = LocalizedText.Read(entry.Details, entry.DetailsArgs)!;
        Assert.StartsWith("Rejected → Submitted, Amount: ", english);
        Assert.Contains("Category: Fuel → Client entertainment", english);
        Assert.EndsWith("The description was changed, The participants were changed", english);
        Assert.Contains("Kategorija: Degalai → Reprezentacija", EnglishByDefault.InLithuanian(() => LocalizedText.Read(entry.Details, entry.DetailsArgs)));
    }

    [Fact]
    public async Task Update_RejectedExpense_IsSubmittedAgain()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        Reject(world, expense);
        world.LoginAs(world.Worker, AppRoles.Employee);

        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, receipt: "CK-9"), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Submitted, result.Status); // a corrected rejected expense goes to the manager again
        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.StartsWith("Rejected → Submitted, Amount: €50.00 → €70.00", LocalizedText.Read(entry.Details, entry.DetailsArgs));
    }

    [Fact]
    public async Task Update_ApprovedExpense_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);

        // An approved expense cannot be changed: otherwise the amount could change after the manager's decision
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, receipt: "CK-9"), CancellationToken.None));
    }

    [Fact]
    public async Task Update_ColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Colleague);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(), CancellationToken.None));
    }

    [Fact]
    public async Task Update_ByManager_IsForbidden()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        // The manager sees the expense but cannot correct it: a matter of rights (403) and not "not found"
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(), CancellationToken.None));
    }

    [Fact]
    public async Task Update_ByManagerWithInvalidData_StillGets403First()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        // First the rights are checked and only then the fields, so that errors do not reveal anything about somebody else's expense
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(date: TestWorld.Today.AddDays(5)), CancellationToken.None));
    }

    [Fact]
    public async Task Update_OldRejectedExpense_KeepingDate_IsAllowed()
    {
        using var world = new TestWorld();
        var oldDate = TestWorld.Today.AddDays(-100); // older than 90 days
        var expense = world.AddExpense(world.Worker, world.Details(date: oldDate));
        Reject(world, expense);
        world.LoginAs(world.Worker, AppRoles.Employee);

        // The date does not change, so the 90-day limit does not apply; otherwise an old rejected expense could not be corrected
        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 70m, date: oldDate, receipt: "CK-9"), CancellationToken.None);

        Assert.Equal(70m, result.Amount);
    }

    [Fact]
    public async Task Update_ChangingDateToTooOld_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Employee);

        // The date changes to one that is too old, so the limit applies
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(date: TestWorld.Today.AddDays(-91)), CancellationToken.None));
    }

    [Fact]
    public async Task Update_IntoDuplicateOfAnotherOwnExpense_IsConflict()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker, world.Details(amount: 50m, receipt: "CK-1"));
        var second = world.AddExpense(world.Worker, world.Details(amount: 60m, receipt: "CK-2"));
        world.LoginAs(world.Worker, AppRoles.Employee);

        // The second expense is changed so that it matches the first one
        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ExpenseService().UpdateAsync(second.Id, world.UpdateRequest(amount: 50m, receipt: "CK-3"), CancellationToken.None));
    }

    [Fact]
    public async Task Update_SavingUnchangedData_IsNotDuplicateOfItself()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker, world.Details(amount: 50m, receipt: "CK-1"));
        world.LoginAs(world.Worker, AppRoles.Employee);

        // The same data: an expense is not a duplicate of itself
        var result = await world.ExpenseService().UpdateAsync(expense.Id, world.UpdateRequest(amount: 50m, receipt: "CK-1"), CancellationToken.None);

        Assert.Equal(expense.Id, result.Id);
    }

    // ---- Deleting ----

    [Fact]
    public async Task Delete_OwnSubmittedExpense_RemovesItAndItsFiles()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        Assert.Single(world.Storage.Files);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None);

        Assert.False(await world.Db.Expenses.AnyAsync());
        Assert.False(await world.Db.Receipts.AnyAsync()); // the document records are removed too
        Assert.Empty(world.Storage.Files);                // and so are the files
        var entry = await world.Db.AuditLogs.SingleAsync();
        Assert.Equal(AuditActions.ExpenseDeleted, entry.Action);
        Assert.Equal("Submitted, €50.00, documents: 1", LocalizedText.Read(entry.Details, entry.DetailsArgs));
    }

    [Fact]
    public async Task Delete_RejectedExpense_RemovesApprovalsToo()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        Reject(world, expense); // a rejection creates an approval record
        world.LoginAs(world.Worker, AppRoles.Employee);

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
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None));

        // An approved expense is kept (accounting): nothing was deleted
        Assert.True(await world.Db.Expenses.AnyAsync());
        Assert.Single(world.Storage.Files);
    }

    [Fact]
    public async Task Delete_ColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Colleague);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ExpenseService().DeleteAsync(expense.Id, CancellationToken.None));
        Assert.True(await world.Db.Expenses.AnyAsync());
    }

    [Fact]
    public async Task Update_WithStaleRowVersion_IsConflict() // another user has just changed the expense
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Worker, AppRoles.Employee);
        var stale = world.UpdateRequest(amount: 70m, receipt: "CK-9") with { RowVersion = [9, 9] }; // a version the database no longer has

        await Assert.ThrowsAsync<ConflictException>(() => world.ExpenseService().UpdateAsync(expense.Id, stale, CancellationToken.None));
    }
}
