using System.Net.Http.Json;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Bank;
using ExpenseFlow.Tests.Support;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.MsSql;

namespace ExpenseFlow.Tests.Integration;

/// <summary>A test environment with a real SQL Server container: InMemory has no RowVersion and no unique indexes.</summary>
/// <remarks>Needs Docker. Only these tests: dotnet test --project tests/ExpenseFlow.Tests --filter-trait "Category=Integration"</remarks>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    /// <summary>The password of the demo accounts, used only in the temporary test container.</summary>
    public const string DemoPassword = "Expense123!";
    private static readonly string JwtKey = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(48));

    // The container gets a random port, so it does not clash with the development database
    private readonly MsSqlContainer _db = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2025-latest").Build();

    /// <summary>The bank the server pays through, in the same memory.</summary>
    public BankHost Bank { get; } = new();

    /// <summary>The accounts of the company, in the same memory.</summary>
    public IdentityHost Identity { get; } = new();

    // A temporary folder for documents, deleted after the tests
    private readonly string _receipts = Path.Combine(Path.GetTempPath(), "expenseflow-tests", Guid.NewGuid().ToString("N"));

    /// <summary>The container starts once for all tests.</summary>
    public async ValueTask InitializeAsync() => await _db.StartAsync();

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _db.DisposeAsync();
        await Bank.DisposeAsync();
        await Identity.DisposeAsync();
        if (Directory.Exists(_receipts))
        {
            Directory.Delete(_receipts, recursive: true);
        }
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing"); // not "Development", so that the LocalDB settings are not used

        // The Testcontainers connection leads to the system database "master", so the tables are created in another one
        var connection = new SqlConnectionStringBuilder(_db.GetConnectionString()) { InitialCatalog = "ExpenseFlowTests" };
        builder.UseSetting("ConnectionStrings:DefaultConnection", connection.ConnectionString);
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.UseSetting("Seed:Enabled", "true");
        builder.UseSetting("Seed:DemoPassword", DemoPassword);
        builder.UseSetting("Seed:Documents", "false"); // drawing is covered by its own tests
        builder.UseSetting("Storage:ReceiptsPath", _receipts);
        // A random JWT key for each run, not saved anywhere
        builder.UseSetting("Jwt:Key", JwtKey);
        // All requests come from the same IP: with a limit of 10 per minute some tests would get a 429
        builder.UseSetting("RateLimiting:LoginPermitLimit", "1000");

        builder.UseSetting("Company:Name", "Logitera, UAB");
        builder.UseSetting("Company:Iban", "LT781000022202000300");
        builder.UseSetting("Company:EmailDomain", "logitera.lt");
        builder.UseSetting("VatRegistry:Url", ""); // tests never ask the real register
        builder.UseSetting("Bank:BaseUrl", "http://bank.test");
        builder.UseSetting("Bank:ApiKey", BankHost.ApiKey);
        builder.UseSetting("Bank:ReturnUrl", BankHost.ReturnUrl);
        builder.UseSetting("Bank:CheckInBackground", "false"); // the tests ask themselves
        builder.UseSetting("CompanySignIn:Authority", IdentityHost.Address);
        builder.UseSetting("CompanySignIn:ClientId", "expenseflow");
        builder.UseSetting("CompanySignIn:ClientSecret", IdentityHost.ClientSecret);
        builder.ConfigureTestServices(services =>
        {
            services.AddHttpClient<IBankGateway, TestBankGateway>().ConfigurePrimaryHttpMessageHandler(() => Bank.Server.CreateHandler());
            services.Configure<OpenIdConnectOptions>(CompanySignInSetup.Scheme, o => o.BackchannelHttpHandler = Identity.Server.CreateHandler());
        });
    }

    /// <summary>A client with cookies, like a browser. HTTPS, because the cookies are marked Secure.</summary>
    public HttpClient CreateBrowserClient() =>
        CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = true,
            AllowAutoRedirect = false,
        });

    /// <summary>Signs in with the cookie and adds the antiforgery token to every request, like the website.</summary>
    public async Task<HttpClient> LoginBrowserAsync(string email, string password = DemoPassword)
    {
        var client = CreateBrowserClient();
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
        login.EnsureSuccessStatusCode();
        await AddAntiforgeryAsync(client);
        return client;
    }

    /// <summary>/auth/me issues the XSRF-TOKEN cookie, as it does for the website after signing in.</summary>
    internal static async Task AddAntiforgeryAsync(HttpClient client)
    {
        var me = await client.GetAsync("/api/v1/auth/me");
        me.EnsureSuccessStatusCode();
        var xsrf = me.Headers.GetValues("Set-Cookie")
            .Select(c => c.Split(';')[0])
            .First(c => c.StartsWith("XSRF-TOKEN=", StringComparison.Ordinal))["XSRF-TOKEN=".Length..];
        client.DefaultRequestHeaders.Add("X-XSRF-TOKEN", Uri.UnescapeDataString(xsrf));
    }
}

/// <summary>All integration tests share one program and one container, because starting takes several seconds.</summary>
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<ApiFactory>
{
    public const string Name = "api";
}
