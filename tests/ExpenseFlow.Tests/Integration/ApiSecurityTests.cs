using System.Net;
using System.Net.Http.Json;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Security tests: each checks one protection (OWASP Top 10:2025).

[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class ApiSecurityTests(ApiFactory factory)
{
    [Fact]
    public async Task Response_Always_HasSecurityHeaders() // the headers are there in a 401 answer too
    {
        var response = await factory.CreateBrowserClient().GetAsync("/api/v1/expenses");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", response.Headers.GetValues("Referrer-Policy").Single());
    }

    [Fact]
    public async Task UnknownRoute_Returns404WithSecurityHeaders() // error answers keep the headers as well
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await client.GetAsync("/api/v1/nera-tokio-adreso");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
    }

    [Theory]
    [InlineData("/swagger")]
    [InlineData("/scalar/v1")]
    [InlineData("/openapi/v1.json")]
    public async Task ApiDescription_WhenOpenApiDisabled_IsNotExposed(string url) // a public server does not give away the list of addresses
    {
        // Not signed in: a 401 even for an address that does not exist, so that a visitor cannot find out which ones do
        var anonymous = await factory.CreateBrowserClient().GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);

        // Signed in: a 404, because the address really is not there (OpenApi:Enabled is not set in the tests)
        var signedIn = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        Assert.Equal(HttpStatusCode.NotFound, (await signedIn.GetAsync(url)).StatusCode);
    }

    [Theory] // each role reaches only what its work needs, also when the address is typed by hand
    [InlineData("lukas.butkus@logitera.lt", "/api/v1/vendors", "/api/v1/projects", "/api/v1/expenses/all", "/api/v1/payments", "/api/v1/approvals")]
    [InlineData("gabija.zukauskiene@logitera.lt", "/api/v1/audit", "/api/v1/audit/users", "/api/v1/employees", "/api/v1/admin/users")]
    [InlineData("egle.petrauskiene@logitera.lt", "/api/v1/vendors", "/api/v1/projects", "/api/v1/expenses/all", "/api/v1/audit", "/api/v1/employees")]
    [InlineData("paulius.jankauskas@logitera.lt", "/api/v1/vendors", "/api/v1/expenses/all", "/api/v1/payments", "/api/v1/approvals", "/api/v1/audit", "/api/v1/admin/users")]
    public async Task AnotherRolesData_IsForbidden(string email, params string[] addresses)
    {
        var client = await factory.LoginBrowserAsync(email);

        foreach (var address in addresses)
        {
            Assert.Equal((address, HttpStatusCode.Forbidden), (address, (await client.GetAsync(address)).StatusCode));
        }
    }

    [Fact]
    public async Task VendorByVatNumber_AnyEmployeeMayAdd_ButOnlyTheAccountantChecks()
    {
        const string company = "LT100091284714"; // in the demo data it is not a vendor yet
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateBrowserClient().GetAsync("/api/v1/vendor-registry/" + company)).StatusCode);

        var employee = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        var added = await employee.PostAsJsonAsync("/api/v1/vendor-registry", new VendorByVatCodeRequest(company));
        Assert.Equal(HttpStatusCode.OK, added.StatusCode);
        Assert.Equal("Kepinių uostas, UAB", (await added.Content.ReadFromJsonAsync<VendorOption>(Json.Options))?.Name);

        // A name cannot be slipped in: the answer comes from the register alone
        var unknown = await employee.PostAsJsonAsync("/api/v1/vendor-registry", new { vatCode = "LT999999999", name = "My own company" });
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.PostAsync("/api/v1/vendors/3/vat-check", null)).StatusCode);

        var accountant = await factory.LoginBrowserAsync("gabija.zukauskiene@logitera.lt");
        Assert.Equal(HttpStatusCode.OK, (await accountant.PostAsync("/api/v1/vendors/3/vat-check", null)).StatusCode);
    }

    [Fact]
    public async Task PasswordHash_IsStoredInsteadOfPassword() // the password is not saved as plain text anywhere
    {
        using var scope = factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();

        var user = await users.FindByEmailAsync("paulius.jankauskas@logitera.lt");

        Assert.NotNull(user);
        Assert.NotEqual(ApiFactory.DemoPassword, user.PasswordHash);
        Assert.StartsWith("AQAAAA", user.PasswordHash); // ASP.NET Core Identity v3 format: PBKDF2 with a salt
    }

    [Fact]
    public async Task SqlInjectionAttempt_InSearch_ReturnsNothingAndNoError() // OWASP A05: values go as parameters, never glued into SQL
    {
        var accountant = await factory.LoginBrowserAsync("gabija.zukauskiene@logitera.lt");

        var response = await accountant.GetAsync("/api/v1/vendors?search=" + Uri.EscapeDataString("' OR 1=1 --"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var found = await response.Content.ReadFromJsonAsync<List<VendorDto>>(Json.Options);
        Assert.NotNull(found);
        Assert.Empty(found); // if the query were glued together from text, it would return every vendor
    }

    [Fact]
    public async Task ScriptInDescription_IsStoredAsTextOnly() // <script> does not run, the API returns the text unchanged
    {
        var client = await factory.LoginBrowserAsync("greta.rimkute@logitera.lt");
        var form = await client.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.NotNull(form);
        var today = ExpenseFlow.Application.Common.LtTime.Today(TimeProvider.System);
        var project = form.Projects.First(p => p.StartDate <= today && (p.EndDate is null || p.EndDate >= today));
        const string script = "<script>alert('x')</script> lunch";
        var request = new ExpenseRequest(form.Vendors[1].Id, project.Id, today, 12.34m, 21, null,
            ExpenseFlow.Application.Enums.ExpenseCategory.Meals, ExpenseFlow.Application.Enums.DocumentType.CashReceipt,
            script, null, "XSS-0001");

        var created = await client.PostAsJsonAsync("/api/v1/expenses", request, Json.Options);

        // The server keeps plain text, and the website shows it as text, because dangerouslySetInnerHTML is not used
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var details = await created.Content.ReadFromJsonAsync<ExpenseDetailsDto>(Json.Options);
        Assert.Equal(script, details!.Description);
    }

    [Fact]
    public async Task MalformedJson_Returns400WithoutInternalDetails() // an error is not a 500 and has no stack trace
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await client.PostAsync("/api/v1/expenses",
            new StringContent("{ ne json", System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Exception", body);
        Assert.DoesNotContain(" at ExpenseFlow", body); // the user does not see a stack trace
    }

    [Fact]
    public async Task Login_TooManyAttempts_Returns429() // rate limiting
    {
        // The same database but a strict limit: in the shared program it is loose, so that tests do not block each other
        await using var strict = factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:LoginPermitLimit", "3"));
        var client = strict.CreateClient();
        var wrong = new LoginRequest("nera.tokio@logitera.lt", "Neteisingas1!");

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 5; i++)
        {
            statuses.Add((await client.PostAsJsonAsync("/api/v1/auth/login", wrong)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, statuses[^1]);
        Assert.Equal(3, statuses.Count(s => s == HttpStatusCode.Unauthorized)); // the first three are a plain 401
    }
}
