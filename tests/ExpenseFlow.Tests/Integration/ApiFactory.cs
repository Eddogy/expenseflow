using System.Net.Http.Json;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Testcontainers.MsSql;

namespace ExpenseFlow.Tests.Integration;

/// <summary>Testų aplinka su tikru SQL Server konteineriu: InMemory neturi RowVersion ir unikalių indeksų.</summary>
/// <remarks>Reikia Docker. Tik šie testai: dotnet test --project tests/ExpenseFlow.Tests --filter-trait "Category=Integration"</remarks>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    /// <summary>Testinių paskyrų slaptažodis – naudojamas tik laikiname testų konteineryje.</summary>
    public const string DemoPassword = "Expense123!";
    private static readonly string JwtKey = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(48));

    // Konteineris gauna atsitiktinį prievadą, todėl nesikerta su kūrimo DB
    private readonly MsSqlContainer _db = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2025-latest").Build();

    // Laikinas čekių aplankas, ištrinamas po testų
    private readonly string _receipts = Path.Combine(Path.GetTempPath(), "expenseflow-tests", Guid.NewGuid().ToString("N"));

    /// <summary>Konteineris startuoja vieną kartą visiems testams.</summary>
    public async ValueTask InitializeAsync() => await _db.StartAsync();

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _db.DisposeAsync();
        if (Directory.Exists(_receipts))
        {
            Directory.Delete(_receipts, recursive: true);
        }
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing"); // ne „Development“, kad nebūtų paimti LocalDB nustatymai

        // Testcontainers ryšys veda į sisteminę „master“ DB, todėl lentelės kuriamos atskiroje DB
        var connection = new SqlConnectionStringBuilder(_db.GetConnectionString()) { InitialCatalog = "ExpenseFlowTests" };
        builder.UseSetting("ConnectionStrings:DefaultConnection", connection.ConnectionString);
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.UseSetting("Seed:Enabled", "true");
        builder.UseSetting("Seed:DemoPassword", DemoPassword);
        builder.UseSetting("Seed:Documents", "false"); // drawing is covered by its own tests
        builder.UseSetting("Storage:ReceiptsPath", _receipts);
        // Atsitiktinis JWT raktas kiekvienam paleidimui, niekur nesaugomas
        builder.UseSetting("Jwt:Key", JwtKey);
        // Visos užklausos ateina iš to paties IP: su riba 10 per minutę dalis testų gautų 429
        builder.UseSetting("RateLimiting:LoginPermitLimit", "1000");
    }

    /// <summary>Klientas su slapukais, kaip naršyklė. HTTPS – nes slapukai pažymėti Secure.</summary>
    public HttpClient CreateBrowserClient() =>
        CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = true,
            AllowAutoRedirect = false,
        });

    /// <summary>Prisijungia slapuku ir prideda antiforgery žetoną prie visų užklausų, kaip svetainė.</summary>
    public async Task<HttpClient> LoginBrowserAsync(string email, string password = DemoPassword)
    {
        var client = CreateBrowserClient();
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
        login.EnsureSuccessStatusCode();

        // /auth/me išduoda XSRF-TOKEN slapuką, kaip svetainei po prisijungimo
        var me = await client.GetAsync("/api/v1/auth/me");
        me.EnsureSuccessStatusCode();
        var xsrf = me.Headers.GetValues("Set-Cookie")
            .Select(c => c.Split(';')[0])
            .First(c => c.StartsWith("XSRF-TOKEN=", StringComparison.Ordinal))["XSRF-TOKEN=".Length..];
        client.DefaultRequestHeaders.Add("X-XSRF-TOKEN", Uri.UnescapeDataString(xsrf));
        return client;
    }
}

/// <summary>Visi integraciniai testai dalijasi viena programa ir vienu konteineriu, nes paleidimas trunka kelias sekundes.</summary>
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<ApiFactory>
{
    public const string Name = "api";
}
