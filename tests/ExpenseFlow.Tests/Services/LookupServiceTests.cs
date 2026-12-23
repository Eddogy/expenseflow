using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Lists for the expense form: only active vendors and projects, VAT rates.
public class LookupServiceTests
{
    [Fact]
    public async Task ExpenseForm_ListsOnlyActiveVendorsAndProjects()
    {
        using var world = new TestWorld();
        world.Vendor.IsActive = true;
        world.Db.Vendors.Add(new Vendor
        {
            Name = "Uždaryta bendrovė",
            VatCode = "LT100000002",
            CompanyCode = "100000002",
            City = "Vilnius",
            Category = ExpenseCategory.Other,
            IsActive = false
        });
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Employee);
        var service = new LookupService(world.Db, world.User);

        var lookups = await service.GetExpenseFormAsync(CancellationToken.None);

        // The inactive vendor is not in the list
        Assert.Equal(world.Vendor.Name, Assert.Single(lookups.Vendors).Name);
        Assert.Equal(VatCalculator.AllowedRates, lookups.VatRates);
        Assert.Contains(lookups.Categories, c => c.Category == ExpenseCategory.Fuel);
    }

    [Fact]
    public async Task ExpenseForm_RequiresLinkedEmployee()
    {
        using var world = new TestWorld();
        world.User.Clear(); // an account without a linked employee
        var service = new LookupService(world.Db, world.User);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetExpenseFormAsync(CancellationToken.None));
    }
}
