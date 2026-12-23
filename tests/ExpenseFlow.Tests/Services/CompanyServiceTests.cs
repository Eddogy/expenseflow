using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// The company is described by the settings of the server until an administrator saves its data.
public class CompanyServiceTests
{
    private static readonly CompanyRequest Ours = new("Kelmo baldai, UAB", "304159566", "LT100058225816", "Miško g. 1, Kelmė", "LT121000011101001000", "CBVILT2X", "kelmobaldai.lt");

    private static TestWorld AdminWorld()
    {
        var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        return world;
    }

    [Fact]
    public async Task Saved_ReplacesTheSettingsEverywhere()
    {
        using var world = AdminWorld();
        Assert.Equal("Logitera, UAB", (await world.CompanyService().GetAsync(CancellationToken.None)).Name);

        await world.CompanyService().UpdateAsync(new(Ours, null), CancellationToken.None);

        world.LoginAs(world.Worker, AppRoles.Employee);
        var form = await world.LookupService().GetExpenseFormAsync(CancellationToken.None);
        Assert.Equal(new CompanyCard("Kelmo baldai, UAB", "304159566", "LT100058225816", "Miško g. 1, Kelmė"), form.Company);
    }

    [Fact]
    public async Task WithoutAnAccount_NothingCanBePaidThroughABank()
    {
        using var world = AdminWorld();
        await world.CompanyService().UpdateAsync(new(Ours with { Iban = "" }, null), CancellationToken.None);

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var desk = await world.PaymentOrderService().GetDeskAsync(CancellationToken.None);
        Assert.Equal((false, false), (desk.CanPayThroughBank, desk.CanPayWithFile));
    }

    [Fact]
    public async Task ChangedAccount_IsInTheAuditLog_WithoutTheNumber()
    {
        using var world = AdminWorld();
        await world.CompanyService().UpdateAsync(new(Ours, null), CancellationToken.None);

        var entry = await world.FreshDb().AuditLogs.SingleAsync(a => a.Action == AuditActions.CompanyChanged);
        Assert.Equal("The bank account was changed", entry.Details);
    }

    [Theory]
    [InlineData(PerDiemBasis.CompanyPolicy, 60)]
    [InlineData(PerDiemBasis.CollectiveAgreement, 49)]
    [InlineData(PerDiemBasis.CollectiveAgreement, 101)]
    public async Task PerDiem_NotBelowWhatTheLawAllows(PerDiemBasis basis, int percent)
    {
        using var world = AdminWorld();
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.CompanyService().UpdateAsync(new(Ours with { PerDiemBasis = basis, PerDiemPercent = percent }, null), CancellationToken.None));
        Assert.Equal("perDiemPercent", error.Field);
    }

    [Fact]
    public async Task PerDiem_OfTheCompany_IsUsedForTrips()
    {
        using var world = AdminWorld();
        await world.CompanyService().UpdateAsync(
            new(Ours with { PerDiemBasis = PerDiemBasis.CollectiveAgreement, PerDiemPercent = 50 }, null), CancellationToken.None);

        world.LoginAs(world.Worker, AppRoles.Employee);
        Assert.Equal(44m, (await world.TripService().CalculateAsync(world.Trip().Dates, CancellationToken.None)).Total); // half of 2 × €44
    }

    [Theory]
    [InlineData("gmail.com", "emailDomain")] // otherwise the whole world could register
    [InlineData("inbox.lt", "emailDomain")]
    public async Task PublicEmailDomain_IsRefused(string domain, string field)
    {
        using var world = AdminWorld();
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.CompanyService().UpdateAsync(new(Ours with { EmailDomain = domain }, null), CancellationToken.None));
        Assert.Equal(field, error.Field);
    }

    [Fact]
    public async Task Iban_WithWrongCheckDigits_IsRefused()
    {
        using var world = AdminWorld();
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.CompanyService().UpdateAsync(new(Ours with { Iban = "LT121000011101001001" }, null), CancellationToken.None));
        Assert.Equal("iban", error.Field);
    }

    [Theory]
    [InlineData(AppRoles.Accountant)] // whoever pays must not change the account the money leaves from
    [InlineData(AppRoles.Manager)]
    [InlineData(AppRoles.Employee)]
    public async Task OnlyAnAdministrator(string role)
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, role);
        await Assert.ThrowsAsync<ForbiddenException>(() => world.CompanyService().GetAsync(CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => world.CompanyService().UpdateAsync(new(Ours, null), CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => world.CompanyService().FindAsync("LT100058225816", CancellationToken.None));
    }
}
