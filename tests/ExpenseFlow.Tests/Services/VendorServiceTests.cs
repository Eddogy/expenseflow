using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Pardavėjų CRUD taisyklės: kodai pagal šalį, PVM kodo unikalumas, trynimas tik be išlaidų.
public class VendorServiceTests
{
    private static VendorRequest Request(string name = "Naujas pardavėjas", string vat = "LT123456789",
        string company = "123456789", string city = "Kaunas", bool active = true) =>
        new(name, vat, company, city, ExpenseCategory.Degalai, active);

    [Fact]
    public async Task Create_Valid_SavesAndReturnsVendor()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        var created = await service.CreateAsync(Request(), CancellationToken.None);

        Assert.True(created.Id > 0);
        Assert.Equal("LT123456789", created.VatCode);
        Assert.Equal(0, created.ExpenseCount);
    }

    [Fact]
    public async Task Create_TrimsTextAndUppercasesVatCode()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        var created = await service.CreateAsync(Request(name: "  Kavinė  ", vat: " lt123456789 "), CancellationToken.None);

        Assert.Equal("Kavinė", created.Name);
        Assert.Equal("LT123456789", created.VatCode);
    }

    [Fact]
    public async Task Create_LithuanianVatCodeWithWrongLength_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            service.CreateAsync(Request(vat: "LT12345"), CancellationToken.None));

        Assert.Equal("vatCode", ex.Field); // svetainė klaidą parodys prie PVM kodo lauko
    }

    [Fact]
    public async Task Create_LithuanianCompanyCodeWithLetters_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            service.CreateAsync(Request(company: "ABC123456"), CancellationToken.None));

        Assert.Equal("companyCode", ex.Field);
    }

    [Fact]
    public async Task Create_ForeignVendorWithLongerCodes_IsAllowed()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        // Latvijos įmonė: 11 skaitmenų kodas ir PVM kodas su LV – Lietuvos taisyklės jai netaikomos
        var created = await service.CreateAsync(Request(vat: "LV40003245999", company: "40003245999", city: "Ryga"), CancellationToken.None);

        Assert.Equal("LV40003245999", created.VatCode);
    }

    [Fact]
    public async Task Create_SameVatCode_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);
        await service.CreateAsync(Request(), CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() => service.CreateAsync(Request(name: "Kitas pavadinimas"), CancellationToken.None));
    }

    [Fact]
    public async Task Update_SavingOwnDataAgain_IsNotConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        // Savo paties PVM kodas nelaikomas dublikatu
        var updated = await service.UpdateAsync(created.Id, Request(city: "Vilnius"), CancellationToken.None);

        Assert.Equal("Vilnius", updated.City);
    }

    [Fact]
    public async Task Update_ToAnotherVendorsVatCode_IsConflict()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);
        await service.CreateAsync(Request(), CancellationToken.None);
        var second = await service.CreateAsync(Request(vat: "LT987654321", company: "987654321"), CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(second.Id, Request(), CancellationToken.None));
    }

    [Fact]
    public async Task Update_UnknownVendor_IsNotFound()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        await Assert.ThrowsAsync<NotFoundException>(() => service.UpdateAsync(9999, Request(), CancellationToken.None));
    }

    [Fact]
    public async Task Delete_VendorWithoutExpenses_RemovesIt()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);
        var created = await service.CreateAsync(Request(), CancellationToken.None);

        await service.DeleteAsync(created.Id, CancellationToken.None);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(created.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Delete_VendorWithExpenses_IsConflict()
    {
        using var world = new TestWorld();
        world.AddExpense(); // išlaida naudoja world.Vendor
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(world.Vendor.Id, CancellationToken.None));
    }

    [Fact]
    public async Task List_FiltersByActiveAndSearch()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Buhalteris);
        var service = new VendorService(world.Db, world.User);
        await service.CreateAsync(Request(name: "Alfa kavinė"), CancellationToken.None);
        await service.CreateAsync(Request(name: "Beta degalinė", vat: "LT987654321", company: "987654321", active: false), CancellationToken.None);

        var active = await service.ListAsync(true, null, CancellationToken.None);
        var search = await service.ListAsync(null, "degalinė", CancellationToken.None);

        Assert.DoesNotContain(active, v => v.Name == "Beta degalinė");
        Assert.Single(search);
    }
}
