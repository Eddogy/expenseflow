using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Sąrašai išlaidos formai: tik aktyvūs pardavėjai ir projektai (R16), PVM tarifai (R13).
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
            Category = ExpenseCategory.Kita,
            IsActive = false
        });
        world.Db.SaveChanges();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        var service = new LookupService(world.Db, world.User);

        var lookups = await service.GetExpenseFormAsync(CancellationToken.None);

        // Neaktyvaus pardavėjo sąraše nėra
        Assert.Equal(world.Vendor.Name, Assert.Single(lookups.Vendors).Name);
        Assert.Equal(VatCalculator.AllowedRates, lookups.VatRates);
        Assert.Contains(lookups.Categories, c => c.Category == ExpenseCategory.Degalai);
    }

    [Fact]
    public async Task ExpenseForm_RequiresLinkedEmployee()
    {
        using var world = new TestWorld();
        world.User.Clear(); // paskyra be susieto darbuotojo
        var service = new LookupService(world.Db, world.User);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetExpenseFormAsync(CancellationToken.None));
    }
}
