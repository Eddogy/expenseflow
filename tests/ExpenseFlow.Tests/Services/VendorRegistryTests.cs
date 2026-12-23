using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Vendors by their VAT number. Anyone may add one, but only under the name the register gives.
public class VendorRegistryTests
{
    private const string Bakery = "LT100091284714";

    private static TestWorld WorldWithBakery()
    {
        var world = new TestWorld();
        world.Registry.Answers[Bakery] = new VatRegistryAnswer(VatRegistration.Registered, "Kepinių uostas, UAB", "Tiltų g. 23, Klaipėdos m., Klaipėdos m. sav.");
        world.LoginAs(world.Worker, AppRoles.Employee);
        return world;
    }

    [Theory]
    [InlineData("LT100091284714")]
    [InlineData(" lt 100091284714 ")]
    [InlineData("100091284714")] // copied from a receipt without the letters
    public async Task Find_UnderstandsHowPeopleTypeIt(string typed)
    {
        using var world = WorldWithBakery();

        var found = await world.VendorRegistryService().FindAsync(typed, CancellationToken.None);

        Assert.Equal((Bakery, VatRegistration.Registered, "Kepinių uostas, UAB", "Klaipėda"), (found.VatCode, found.Registration, found.Name, found.City));
        Assert.Null(found.Existing);
    }

    [Fact]
    public async Task Find_VendorOfOurList_DoesNotAskTheRegister()
    {
        using var world = WorldWithBakery();

        var found = await world.VendorRegistryService().FindAsync(world.Vendor.VatCode, CancellationToken.None);

        Assert.Equal(world.Vendor.Id, found.Existing?.Id);
        Assert.Equal(0, world.Registry.Asked);
    }

    [Theory]
    [InlineData("LT12345")]
    [InlineData("12345")]
    [InlineData("../../admin")]
    public async Task Find_NotAVatNumber_IsRefusedBeforeAsking(string typed)
    {
        using var world = WorldWithBakery();

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => world.VendorRegistryService().FindAsync(typed, CancellationToken.None));

        Assert.Equal("vatCode", error.Field);
        Assert.Equal(0, world.Registry.Asked);
    }

    [Fact]
    public async Task Add_ByAnEmployee_SavesWhatTheRegisterSaid()
    {
        using var world = WorldWithBakery();

        var added = await world.VendorRegistryService().AddAsync(Bakery, CancellationToken.None);

        var vendor = await world.FreshDb().Vendors.SingleAsync(v => v.Id == added.Id);
        Assert.Equal(("Kepinių uostas, UAB", Bakery, "Klaipėda", true), (vendor.Name, vendor.VatCode, vendor.City, vendor.IsActive));
        Assert.True(vendor.VatRegistered);
        Assert.Equal(TestWorld.Now.UtcDateTime, vendor.VatCheckedAt);
        Assert.Single(await world.FreshDb().AuditLogs.Where(a => a.Action == AuditActions.VendorAdded).ToListAsync());
    }

    [Fact]
    public async Task Add_Twice_GivesTheSameVendor()
    {
        using var world = WorldWithBakery();
        var first = await world.VendorRegistryService().AddAsync(Bakery, CancellationToken.None);

        var second = await world.VendorRegistryService().AddAsync(Bakery, CancellationToken.None);

        Assert.Equal(first.Id, second.Id);
    }

    [Theory]
    [InlineData(VatRegistration.NotRegistered, null)]
    [InlineData(VatRegistration.Unknown, null)]
    [InlineData(VatRegistration.Registered, null)] // some countries do not show the name
    public async Task Add_WithoutANameFromTheRegister_IsRefused(VatRegistration registration, string? name)
    {
        using var world = WorldWithBakery();
        world.Registry.Answers["DE123456789"] = new VatRegistryAnswer(registration, name);

        await Assert.ThrowsAsync<BusinessRuleException>(() => world.VendorRegistryService().AddAsync("DE123456789", CancellationToken.None));

        Assert.Equal(1, await world.FreshDb().Vendors.CountAsync());
    }

    [Fact]
    public async Task Add_VendorNoLongerUsed_IsConflict()
    {
        using var world = WorldWithBakery();
        world.Vendor.IsActive = false;
        await world.Db.SaveChangesAsync(TestContext.Current.CancellationToken);

        await Assert.ThrowsAsync<ConflictException>(() => world.VendorRegistryService().AddAsync(world.Vendor.VatCode, CancellationToken.None));
    }

    [Fact]
    public async Task Check_RemembersTheAnswer_AndSilenceDoesNotWipeItOut()
    {
        using var world = WorldWithBakery();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        world.Registry.Answers[world.Vendor.VatCode] = new VatRegistryAnswer(VatRegistration.NotRegistered);

        var vendor = await world.VendorRegistryService().CheckAsync(world.Vendor.Id, CancellationToken.None);
        Assert.False(vendor.VatRegistered);

        world.Registry.Answers.Clear();
        await Assert.ThrowsAsync<ConflictException>(() => world.VendorRegistryService().CheckAsync(world.Vendor.Id, CancellationToken.None));
        Assert.False((await world.FreshDb().Vendors.SingleAsync()).VatRegistered);
    }

    [Fact]
    public async Task Check_ByAnEmployee_Forbidden()
    {
        using var world = WorldWithBakery();
        await Assert.ThrowsAsync<ForbiddenException>(() => world.VendorRegistryService().CheckAsync(world.Vendor.Id, CancellationToken.None));
    }

    // ---- What a vendor without a VAT number means ----

    [Fact]
    public async Task VendorsWithoutVatNumber_MayBeMany_ButNotWithTheSameName()
    {
        using var world = WorldWithBakery();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var farmer = new VendorRequest("Ūkininkas Petraitis", "", "", "Kaunas", ExpenseCategory.Meals, IsActive: true);

        await world.VendorService().CreateAsync(farmer, CancellationToken.None);
        await world.VendorService().CreateAsync(farmer with { Name = "Ūkininkas Jonaitis" }, CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() => world.VendorService().CreateAsync(farmer, CancellationToken.None));
        Assert.Equal(0, world.Registry.Asked);
    }

    [Fact]
    public async Task ExpenseFromSomebodyWhoIsNotAVatPayer_HasNoVat()
    {
        using var world = WorldWithBakery();
        world.Vendor.VatCode = string.Empty;
        await world.Db.SaveChangesAsync(TestContext.Current.CancellationToken);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => world.ExpenseService().CreateAsync(world.Request(vatRate: 21), CancellationToken.None));
        Assert.Equal("vatRate", error.Field);

        var created = await world.ExpenseService().CreateAsync(world.Request(vatRate: 0), CancellationToken.None);
        Assert.Equal(0m, created.VatAmount);
    }

    [Fact]
    public async Task NewVatNumberOfAVendor_IsCheckedAgain()
    {
        using var world = WorldWithBakery();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var id = world.Vendor.Id;
        VendorRequest Request(string vat) => new("Oktana, UAB", vat, "", "Kaunas", ExpenseCategory.Fuel, IsActive: true);

        Assert.True((await world.VendorService().UpdateAsync(id, Request(Bakery), CancellationToken.None)).VatRegistered);
        await world.VendorService().UpdateAsync(id, Request(Bakery), CancellationToken.None);
        Assert.Equal(1, world.Registry.Asked); // the same number is not asked about again

        Assert.Null((await world.VendorService().UpdateAsync(id, Request("LT100000002"), CancellationToken.None)).VatRegistered);
    }

    // ---- The form suggests what this person chose the last time ----

    [Fact]
    public async Task Lookups_SuggestTheCategoryOfTheLastExpense()
    {
        using var world = WorldWithBakery();
        world.AddExpense(details: world.Details(category: ExpenseCategory.Meals));
        world.AddExpense(world.Colleague, world.Details(category: ExpenseCategory.Equipment)); // somebody else's habit does not matter

        var mine = await world.LookupService().GetExpenseFormAsync(CancellationToken.None);
        Assert.Equal(ExpenseCategory.Meals, mine.Vendors.Single().Category);

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var hers = await world.LookupService().GetExpenseFormAsync(CancellationToken.None);
        Assert.Equal(ExpenseCategory.Fuel, hers.Vendors.Single().Category);
    }
}
