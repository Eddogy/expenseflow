using System.Buffers.Text;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Tests.Support;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// The whole way: our server sends the browser to the accounts of the company, a person presses their name and comes back.
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class CompanySignInTests(ApiFactory factory)
{
    // Accounts of the test service (Account.cs there)
    private const string Paulius = "a-1001";
    private const string Lukas = "a-1005";
    private const string Stranger = "a-2001";
    private const string FalseDirector = "a-2002";
    private const string Nobody = "";

    private static readonly string Secret = RandomText();

    private static string RandomText() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    private static string Sha256(string text) => Base64Url.EncodeToString(SHA256.HashData(Encoding.UTF8.GetBytes(text)));

    /// <summary>Follows the browser from the button to the last page.</summary>
    private async Task<HttpResponseMessage> SignInAsync(HttpClient browser, string account, string start = "/api/v1/auth/company?from=/reports/monthly&lang=lt")
    {
        var question = (await browser.GetAsync(start)).Headers.Location!;
        Assert.StartsWith(IdentityHost.Address + "/connect/authorize", question.ToString());

        var back = await factory.Identity.ChooseAsync(question, account);
        var afterCallback = await browser.GetAsync(back.PathAndQuery);
        return await browser.GetAsync(afterCallback.Headers.Location);
    }

    private static string PhoneStart(string state) => $"/api/v1/auth/company/phone?challenge={Sha256(Secret)}&state={state}";

    /// <summary>The link the page for the phone opens the app with.</summary>
    private static Dictionary<string, string> LinkToApp(HttpResponseMessage page)
    {
        var link = page.Headers.GetValues("Refresh").Single()["0; url=".Length..];
        Assert.StartsWith("expenseflow://sign-in?", link);
        return QueryHelpers.ParseQuery(link[link.IndexOf('?')..]).ToDictionary(p => p.Key, p => p.Value.ToString());
    }

    [Fact]
    public async Task Employee_ComesBackSignedIn_ToThePageTheyWanted()
    {
        var browser = factory.CreateBrowserClient();

        var last = await SignInAsync(browser, Paulius);

        Assert.Equal("/reports/monthly", last.Headers.Location!.ToString());
        var me = await browser.GetFromJsonAsync<MeDto>("/api/v1/auth/me");
        Assert.Equal("paulius.jankauskas@logitera.lt", me!.Email);
    }

    [Theory]
    [InlineData("https://stranger.example")]
    [InlineData("//stranger.example")]
    public async Task AddressOfAnotherWebsite_IsNotFollowed(string from)
    {
        var last = await SignInAsync(factory.CreateBrowserClient(), Paulius, $"/api/v1/auth/company?from={Uri.EscapeDataString(from)}");

        Assert.Equal("/", last.Headers.Location!.ToString());
    }

    [Theory]
    [InlineData(Stranger, "unknown")]
    [InlineData(FalseDirector, "unconfirmed")] // claims the email of the director, but the service does not vouch for it
    public async Task WhoeverIsNotOurs_StaysOutside(string account, string problem)
    {
        var browser = factory.CreateBrowserClient();

        var last = await SignInAsync(browser, account);

        Assert.Equal("/login?problem=" + problem, last.Headers.Location!.ToString());
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/v1/auth/me")).StatusCode);
    }

    [Fact]
    public async Task ChangedTheirMind_IsBackAtTheSignInPage()
    {
        var browser = factory.CreateBrowserClient();
        var question = (await browser.GetAsync("/api/v1/auth/company")).Headers.Location!;

        var back = await factory.Identity.ChooseAsync(question, Nobody);
        var answer = await browser.GetAsync(back.PathAndQuery);

        Assert.Equal("/login?problem=cancelled", answer.Headers.Location!.ToString());
    }

    [Fact]
    public async Task ItsCookies_AreExplainedInThePrivacyNotice()
    {
        var browser = factory.CreateBrowserClient();
        var start = await browser.GetAsync("/api/v1/auth/company");
        var back = await factory.Identity.ChooseAsync(start.Headers.Location!, Paulius);
        var finish = await browser.GetAsync(back.PathAndQuery);

        var names = start.Headers.GetValues("Set-Cookie").Concat(finish.Headers.GetValues("Set-Cookie")).Select(c => c.Split('=')[0]).ToList();

        Assert.True(names.Count >= 3);
        Assert.All(names, name => Assert.StartsWith("ExpenseFlow.Company", name));
        Assert.Contains("ExpenseFlow.Company…", await File.ReadAllTextAsync(ApiContractTests.InRepository("web", "src", "pages", "PrivacyPage.tsx")));
    }

    [Fact]
    public async Task AnswerStolenIntoAnotherBrowser_IsRefused()
    {
        var question = (await factory.CreateBrowserClient().GetAsync("/api/v1/auth/company")).Headers.Location!;
        var back = await factory.Identity.ChooseAsync(question, Lukas);

        var thief = factory.CreateBrowserClient();
        var answer = await thief.GetAsync(back.PathAndQuery);

        Assert.Equal("/login?problem=failed", answer.Headers.Location!.ToString());
        Assert.Equal(HttpStatusCode.Unauthorized, (await thief.GetAsync("/api/v1/auth/me")).StatusCode);
    }

    [Fact]
    public async Task ServiceIsOff_ThePersonIsToldSo()
    {
        await using var server = factory.WithWebHostBuilder(b => b.ConfigureTestServices(services =>
            services.Configure<OpenIdConnectOptions>(CompanySignInSetup.Scheme, o => o.BackchannelHttpHandler = new Silence())));
        using var browser = server.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });

        var answer = await browser.GetAsync("/api/v1/auth/company");

        Assert.Equal("/login?problem=unavailable", answer.Headers.Location!.ToString());
    }

    private sealed class Silence : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            throw new HttpRequestException("Nobody answers.");
    }

    [Fact]
    public async Task Phone_GetsACode_ThatWorksOnceAndOnlyWithItsSecret()
    {
        var state = RandomText();
        var link = LinkToApp(await SignInAsync(factory.CreateBrowserClient(), Paulius, PhoneStart(state)));
        Assert.Equal(state, link["state"]);

        var app = factory.CreateBrowserClient();
        var answer = await app.PostAsJsonAsync("/api/v1/auth/company/token", new CompanyTokenRequest(link["code"], Secret));
        var tokens = await answer.Content.ReadFromJsonAsync<TokenResponse>();
        app.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens!.AccessToken);
        Assert.Equal("paulius.jankauskas@logitera.lt", (await app.GetFromJsonAsync<MeDto>("/api/v1/auth/me"))!.Email);

        var again = await app.PostAsJsonAsync("/api/v1/auth/company/token", new CompanyTokenRequest(link["code"], Secret));
        Assert.Equal(HttpStatusCode.Unauthorized, again.StatusCode);
    }

    [Fact]
    public async Task Phone_AnotherAppWithTheCode_GetsNothing()
    {
        var link = LinkToApp(await SignInAsync(factory.CreateBrowserClient(), Paulius, PhoneStart(RandomText())));

        var answer = await factory.CreateBrowserClient().PostAsJsonAsync("/api/v1/auth/company/token", new CompanyTokenRequest(link["code"], RandomText()));

        Assert.Equal(HttpStatusCode.Unauthorized, answer.StatusCode);
    }

    [Fact]
    public async Task Phone_SignsInOnlyTheApp_NotTheBrowser()
    {
        var browser = factory.CreateBrowserClient();

        await SignInAsync(browser, Paulius, PhoneStart(RandomText()));

        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/v1/auth/me")).StatusCode);
    }

    [Theory]
    [InlineData("short")]
    [InlineData("\"><script>alert(1)</script>")]
    public async Task Phone_OnlyRandomTextGoesIntoTheLink(string state)
    {
        var answer = await factory.CreateBrowserClient().GetAsync(PhoneStart(Uri.EscapeDataString(state)));

        Assert.Equal(HttpStatusCode.BadRequest, answer.StatusCode);
    }

    [Fact]
    public async Task PersonFromTheList_NeedsNoInvitation_AndStrangersPasswordStopsWorking()
    {
        // Somebody has registered with the email of the new colleague before the colleague came
        const string Email = "ruta@elsewhere.example";
        using var scope = factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
        await users.CreateAsync(new IdentityUser { UserName = Email, Email = Email }, ApiFactory.DemoPassword);
        db.Employees.Add(new Employee { FirstName = "Rūta", LastName = "Kitokia", Email = Email, Position = "Tester", Department = "IT" });
        await db.SaveChangesAsync();

        try
        {
            var browser = factory.CreateBrowserClient();
            await SignInAsync(browser, Stranger);

            var me = await browser.GetFromJsonAsync<MeDto>("/api/v1/auth/me");
            Assert.Equal(("Rūta Kitokia", false, false), (me!.DisplayName, me.IsPending, me.HasPassword));
            var withPassword = await factory.CreateBrowserClient().PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(Email, ApiFactory.DemoPassword));
            Assert.Equal(HttpStatusCode.Unauthorized, withPassword.StatusCode);
        }
        finally
        {
            // The other tests expect that the company does not know her. The server has changed the account since,
            // so it is read again: deleting the old copy would quietly fail.
            await db.Employees.Where(e => e.Email == Email).ExecuteDeleteAsync();
            using var fresh = factory.Services.CreateScope();
            var accounts = fresh.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
            Assert.True((await accounts.DeleteAsync((await accounts.FindByEmailAsync(Email))!)).Succeeded);
        }
    }
}
