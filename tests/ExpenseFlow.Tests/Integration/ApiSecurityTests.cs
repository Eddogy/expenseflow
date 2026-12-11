using System.Net;
using System.Net.Http.Json;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Saugumo testai: kiekvienas tikrina vieną apsaugą (OWASP Top 10:2025).

[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class ApiSecurityTests(ApiFactory factory)
{
    [Fact]
    public async Task Response_Always_HasSecurityHeaders() // A02: antraštės yra ir 401 atsakyme
    {
        var response = await factory.CreateBrowserClient().GetAsync("/api/v1/expenses");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", response.Headers.GetValues("Referrer-Policy").Single());
    }

    [Fact]
    public async Task UnknownRoute_Returns404WithSecurityHeaders() // A02, A10: ir klaidų atsakymuose antraštės lieka
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@expenseflow.lt");

        var response = await client.GetAsync("/api/v1/nera-tokio-adreso");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
    }

    [Theory]
    [InlineData("/swagger")]
    [InlineData("/scalar/v1")]
    [InlineData("/openapi/v1.json")]
    public async Task ApiDescription_WhenOpenApiDisabled_IsNotExposed(string url) // A02: viešame serveryje adresų sąrašo neatskleidžiame
    {
        // Be prisijungimo – 401 net neegzistuojančiam adresui, kad lankytojas nesužinotų, ar adresas yra
        var anonymous = await factory.CreateBrowserClient().GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);

        // Prisijungus – 404: adreso tikrai nėra, nes OpenApi:Enabled testuose nenustatytas
        var signedIn = await factory.LoginBrowserAsync("paulius.jankauskas@expenseflow.lt");
        Assert.Equal(HttpStatusCode.NotFound, (await signedIn.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task PasswordHash_IsStoredInsteadOfPassword() // A04: slaptažodis niekur nesaugomas atviru tekstu
    {
        using var scope = factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();

        var user = await users.FindByEmailAsync("paulius.jankauskas@expenseflow.lt");

        Assert.NotNull(user);
        Assert.NotEqual(ApiFactory.DemoPassword, user.PasswordHash);
        Assert.StartsWith("AQAAAA", user.PasswordHash); // ASP.NET Core Identity v3 formatas: PBKDF2 su druska
    }

    [Fact]
    public async Task SqlInjectionAttempt_InSearch_ReturnsNothingAndNoError() // A05: parametrai, ne sujungtas tekstas
    {
        var accountant = await factory.LoginBrowserAsync("gabija.zukauskiene@expenseflow.lt");

        var response = await accountant.GetAsync("/api/v1/vendors?search=" + Uri.EscapeDataString("' OR 1=1 --"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var found = await response.Content.ReadFromJsonAsync<List<VendorDto>>(Json.Options);
        Assert.NotNull(found);
        Assert.Empty(found); // jei užklausa būtų klijuojama tekstu, grąžintų visus pardavėjus
    }

    [Fact]
    public async Task ScriptInDescription_IsStoredAsTextOnly() // A05: <script> nevykdomas, API grąžina tekstą be pakeitimų
    {
        var client = await factory.LoginBrowserAsync("greta.rimkute@expenseflow.lt");
        var form = await client.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.NotNull(form);
        var today = ExpenseFlow.Application.Common.LtTime.Today(TimeProvider.System);
        var project = form.Projects.First(p => p.StartDate <= today && (p.EndDate is null || p.EndDate >= today));
        const string script = "<script>alert('x')</script> pietūs";
        var request = new ExpenseRequest(form.Vendors[1].Id, project.Id, today, 12.34m, 21, null,
            ExpenseFlow.Application.Enums.ExpenseCategory.Maitinimas, ExpenseFlow.Application.Enums.DocumentType.KasosKvitas,
            script, null, "XSS-0001");

        var created = await client.PostAsJsonAsync("/api/v1/expenses", request, Json.Options);

        // Serveris saugo paprastą tekstą; svetainė jį rodo kaip tekstą, nes dangerouslySetInnerHTML nenaudojamas
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var details = await created.Content.ReadFromJsonAsync<ExpenseDetailsDto>(Json.Options);
        Assert.Equal(script, details!.Description);
    }

    [Fact]
    public async Task MalformedJson_Returns400WithoutInternalDetails() // A10: klaida – ne 500 ir ne steko pėdsakas
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@expenseflow.lt");

        var response = await client.PostAsync("/api/v1/expenses",
            new StringContent("{ ne json", System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Exception", body);
        Assert.DoesNotContain(" at ExpenseFlow", body); // steko pėdsako naudotojui nerodome
    }

    [Fact]
    public async Task Login_TooManyAttempts_Returns429() // A06/A07: užklausų ribojimas
    {
        // Ta pati DB, bet griežta riba: bendroje programoje ji atlaisvinta, kad testai nesiblokuotų
        await using var strict = factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:LoginPermitLimit", "3"));
        var client = strict.CreateClient();
        var wrong = new LoginRequest("nera.tokio@expenseflow.lt", "Neteisingas1!");

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 5; i++)
        {
            statuses.Add((await client.PostAsJsonAsync("/api/v1/auth/login", wrong)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, statuses[^1]);
        Assert.Equal(3, statuses.Count(s => s == HttpStatusCode.Unauthorized)); // pirmos trys – paprastas 401
    }
}
