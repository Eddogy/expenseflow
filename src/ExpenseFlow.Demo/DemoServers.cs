using System.Security.Cryptography;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Demo.Browser;
using ExpenseFlow.Demo.Services;
using ExpenseFlow.Infrastructure;
using ExpenseFlow.Infrastructure.Bank;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.TestBank;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.ApplicationParts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace ExpenseFlow.Demo;

/// <summary>
/// Starts the API and the test bank in memory. Only what a browser does not have is replaced: the network, the disk,
/// SQL Server, encryption and drawing. Rules, rights, sums and answers come from the same code as on a real server.
/// </summary>
public sealed class DemoServers(Uri website, SampleFiles samples)
{
    private readonly DemoClock _clock = new(samples.MadeOn);
    private readonly SignedOnly _protection = new(RandomNumberGenerator.GetBytes(32));

    public MemoryServer Api { get; } = new();

    public MemoryServer Bank { get; } = new();

    public DemoClock Clock => _clock;

    /// <summary>The password of every sample person. It is made anew on each start and is known only to this page.</summary>
    public string Password { get; } = $"Demo-1-{Convert.ToHexString(RandomNumberGenerator.GetBytes(12))}";

    public async Task StartAsync()
    {
        await StartBankAsync();
        await StartApiAsync();
    }

    private async Task StartBankAsync()
    {
        var builder = Empty("ExpenseFlow.TestBank", new() { ["Bank:PublicUrl"] = new Uri(website, "bank").ToString() });
        BankProgram.AddBank(builder);
        InMemory(builder.Services, Bank);

        // The key of the API is checked by a real bank; here nobody else can reach it
        builder.Environment.EnvironmentName = Environments.Development;

        var bank = builder.Build();
        BankProgram.UseBank(bank);
        await bank.StartAsync();
    }

    private async Task StartApiAsync()
    {
        var builder = Empty("ExpenseFlow.Api", new()
        {
            ["Company:Name"] = "Logitera, UAB",
            ["Company:Code"] = "304159566",
            ["Company:VatCode"] = "LT100058225816",
            ["Company:Address"] = "Sandėlių g. 52, Kaunas",
            ["Company:Iban"] = "LT781000022202000300",
            ["Company:EmailDomain"] = "logitera.lt",
            ["Seed:Enabled"] = "true",
            ["Bank:BaseUrl"] = "https://bank.demo",
            ["Bank:ReturnUrl"] = new Uri(website, "payments/orders").ToString(),
            ["Storage:ReceiptsPath"] = "/receipts",
            ["RateLimiting:LoginPermitLimit"] = "1000", // changing roles is signing in, and there is nobody to protect from
            ["Jwt:Key"] = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), // tokens are for the phone app
            ["Jwt:AccessTokenMinutes"] = "1440", // it works while the app is open, so a token never has to be renewed
            ["Jwt:Issuer"] = "demo",
            ["Jwt:Audience"] = "demo",
        });

        // Without this MVC would also look for controllers in the libraries that are left out (see the project file)
        var controllers = new ApplicationPartManager();
        controllers.ApplicationParts.Add(new AssemblyPart(typeof(ServerSetup).Assembly));
        builder.Services.AddSingleton(controllers);

        builder.AddExpenseFlow(database => database
            .UseInMemoryDatabase("demo")
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
        InMemory(builder.Services, Api);

        var services = builder.Services;
        services.AddSingleton<IReceiptStorage>(new BrowserReceiptStorage(new HttpClient { BaseAddress = new Uri(website, "samples/") }, samples));
        services.AddSingleton<IPdfReportGenerator, NoPdf>();
        services.AddSingleton<IExpenseSheetPdf, NoPdf>();
        services.AddHttpClient<IBankGateway, TestBankGateway>().ConfigurePrimaryHttpMessageHandler(() => new MemoryHandler(Bank));
        // Hashing is made slow on purpose, against stolen databases. This password is not worth stealing, and people would wait
        services.Configure<PasswordHasherOptions>(o => o.IterationCount = 1);

        var api = builder.Build();
        api.UseExpenseFlow();
        await api.Services.InitializeDatabaseAsync(seedTestData: true, Password);
        await DescribeSamplesAsync(api.Services);
        await api.StartAsync();
    }

    private static WebApplicationBuilder Empty(string program, Dictionary<string, string?> settings)
    {
        Directory.CreateDirectory("/wwwroot"); // the pictures of the bank lie next to the website, but the folder must exist
        // The usual CreateBuilder would look for files, environment variables and a network
        var builder = WebApplication.CreateEmptyBuilder(new WebApplicationOptions
        {
            ApplicationName = program,
            ContentRootPath = "/",
            EnvironmentName = Environments.Production,
        });
        builder.Configuration.AddInMemoryCollection(settings);
        builder.Logging.AddProvider(new BrowserLog());
        builder.Services.AddRouting();
        return builder;
    }

    private void InMemory(IServiceCollection services, MemoryServer server)
    {
        services.AddSingleton<IServer>(server);
        services.Replace(ServiceDescriptor.Singleton<TimeProvider>(_clock));
        services.AddSingleton<IDataProtectionProvider>(_protection);
        // It would prepare encryption keys at the start
        foreach (var keys in services.Where(s => s.ImplementationType?.Name == "DataProtectionHostedService").ToList())
        {
            services.Remove(keys);
        }
    }

    /// <summary>Sizes and fingerprints of the drawn documents, so that a sample handed in again is recognised as a duplicate.</summary>
    private async Task DescribeSamplesAsync(IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        foreach (var receipt in await db.Receipts.ToListAsync())
        {
            if (samples.Files.TryGetValue(receipt.StoredName, out var file))
            {
                db.Entry(receipt).Property(r => r.FileSize).CurrentValue = file.Size;
                db.Entry(receipt).Property(r => r.Sha256).CurrentValue = file.Sha256;
            }
        }

        await db.SaveChangesAsync();
    }
}
