using ExpenseFlow.Api.Common;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Unit;

// Wrong settings stop the server at once, instead of a person at the sign-in page.
public sealed class CompanySignInSetupTests
{
    private static void Start(string authority, string clientId = "expenseflow") => new ServiceCollection().AddCompanySignIn(
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["CompanySignIn:Authority"] = authority,
            ["CompanySignIn:ClientId"] = clientId,
        }).Build());

    [Theory]
    [InlineData("")] // the company has no accounts elsewhere
    [InlineData("https://accounts.google.com")]
    [InlineData("https://login.microsoftonline.com/0c5a1b4e-0000-4000-8000-000000000000/v2.0")]
    public void GoodSettings(string authority) => Start(authority);

    // These let in accounts of every company in the world, and anybody could give himself the email of our director
    [Theory]
    [InlineData("https://login.microsoftonline.com/common/v2.0")]
    [InlineData("https://login.microsoftonline.com/organizations/v2.0")]
    [InlineData("https://login.microsoftonline.com/consumers/v2.0")]
    public void AccountsOfEverybody_AreRefused(string authority) =>
        Assert.Contains("one company", Assert.Throws<InvalidOperationException>(() => Start(authority)).Message);

    [Fact]
    public void NotAnAddress_IsRefused() => Assert.Throws<InvalidOperationException>(() => Start("microsoft"));

    [Fact]
    public void WithoutClientId_IsRefused() => Assert.Throws<InvalidOperationException>(() => Start("https://accounts.google.com", clientId: ""));
}
