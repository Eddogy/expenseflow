using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Tests.Integration;

// A company starts the system for the first time: an empty database, nobody to sign in, a code in the log of the server.
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class SetupTests(ApiFactory factory)
{
    private const string Password = "Pirmas-kartas-1";

    private static readonly CompanyRequest Company = new("Kelmo baldai, UAB", "304159566", null, "Miško g. 1, Kelmė", "LT121000011101001000", null, null);

    [Fact]
    public async Task FirstStart_FromAnEmptyDatabaseToThePersonWhoCameWithAnInvitation()
    {
        var log = new LogLines();
        await using var empty = EmptySystem(log);
        var client = Browser(empty);

        // Nobody is here yet, and the code is only in the log
        Assert.True((await client.GetFromJsonAsync<SetupStatus>("/api/v1/setup", Json.Options))!.IsNeeded);
        var code = Regex.Match(string.Join('\n', log.Lines), "Setup code: ([A-Z0-9]{4}-[A-Z0-9]{4})").Groups[1].Value;
        Assert.NotEmpty(code);

        var admin = new FirstPersonRequest("Rasa", "Rasaitė", "Direktorė", "rasa@kelmobaldai.lt", Password);
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(client, "/api/v1/setup", new SetupRequest("AAAA-AAAA", Company, admin))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(client, "/api/v1/setup/company", new SetupLookupRequest("AAAA-AAAA", "LT100058225816"))).StatusCode);

        // Two at the same moment: there is one company and one first administrator
        var answers = await Task.WhenAll(
            PostAsync(client, "/api/v1/setup", new SetupRequest(code, Company, admin)),
            PostAsync(Browser(empty), "/api/v1/setup", new SetupRequest(code.ToLowerInvariant(), Company, admin with { Email = "kitas@kelmobaldai.lt" })));
        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.Conflict], answers.Select(a => a.StatusCode).Order());

        // Once is enough, also with the right code
        Assert.Equal(HttpStatusCode.Conflict, (await PostAsync(Browser(empty), "/api/v1/setup", new SetupRequest(code, Company, admin))).StatusCode);
        var status = await client.GetFromJsonAsync<SetupStatus>("/api/v1/setup", Json.Options);
        Assert.Equal((false, "kelmobaldai.lt"), (status!.IsNeeded, status.EmailDomain));

        var me = answers[0].StatusCode == HttpStatusCode.NoContent ? "rasa@kelmobaldai.lt" : "kitas@kelmobaldai.lt";
        var rasa = await SignInAsync(empty, me, Password);
        var home = await rasa.GetFromJsonAsync<DashboardDto>("/api/v1/dashboard", Json.Options);
        Assert.Equal(new SetupSteps(HasCompanyAccount: true, HasPeople: false, HasAccountant: false), home!.Admin!.Setup);

        // The list from Excel, then the invitations
        var list = new PeopleImportRequest($"Vardas ir pavardė\tEl. paštas\tPareigos\tSkyrius\tVadovas\nOna Onaitė\tona@kelmobaldai.lt\tSiuvėja\tCechas\t{me}");
        Assert.True((await ReadAsync<PeopleImportResult>(await PostAsync(rasa, "/api/v1/employees/import/check", list))).IsReady);
        var saved = await ReadAsync<PeopleImportResult>(await PostAsync(rasa, "/api/v1/employees/import", list));
        var ids = new InvitePeopleRequest(saved.SavedIds);
        var old = Assert.Single(await ReadAsync<List<InvitationDto>>(await PostAsync(rasa, "/api/v1/employees/invitations", ids)));
        var invitation = Assert.Single(await ReadAsync<List<InvitationDto>>(await PostAsync(rasa, "/api/v1/employees/invitations", ids)));

        // Without a password nobody gets in, and only the newest link works, once
        Assert.Equal(HttpStatusCode.Unauthorized, (await PostAsync(Browser(empty), "/api/v1/auth/login", new LoginRequest("ona@kelmobaldai.lt", Password))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await FirstPasswordAsync(empty, old)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await FirstPasswordAsync(empty, invitation)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await FirstPasswordAsync(empty, invitation)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await PostAsync(rasa, "/api/v1/employees/invitations", ids)).StatusCode); // already here

        // Ona can submit an expense at once: a project is waiting
        var ona = await SignInAsync(empty, "ona@kelmobaldai.lt", Password);
        var form = await ona.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.Equal("General expenses", Assert.Single(form!.Projects).Name);
        Assert.Null(form.HireDate);
        Assert.Equal("Kelmo baldai, UAB", form.Company.Name);
    }

    [Fact]
    public async Task SystemInUse_CannotBeSetUpAgain()
    {
        var client = factory.CreateBrowserClient();
        Assert.False((await client.GetFromJsonAsync<SetupStatus>("/api/v1/setup", Json.Options))!.IsNeeded);
        var answer = await client.PostAsJsonAsync("/api/v1/setup",
            new SetupRequest("AAAA-AAAA", Company, new FirstPersonRequest("Rasa", "Rasaitė", "Direktorė", "rasa@kelmobaldai.lt", Password)), Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, answer.StatusCode);
    }

    [Theory]
    [InlineData("gabija.zukauskiene@logitera.lt")]
    [InlineData("egle.petrauskiene@logitera.lt")]
    [InlineData("paulius.jankauskas@logitera.lt")]
    public async Task CompanyAndPeople_OnlyForTheAdministrator(string email)
    {
        var client = await factory.LoginBrowserAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/company")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync("/api/v1/company", new UpdateCompanyRequest(Company, null), Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(client, "/api/v1/employees/import", new PeopleImportRequest("x"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(client, "/api/v1/employees/invitations", new InvitePeopleRequest([1]))).StatusCode);
    }

    private WebApplicationFactory<Program> EmptySystem(LogLines log) => factory.WithWebHostBuilder(builder =>
    {
        // Another database in the same container
        var connection = new SqlConnectionStringBuilder(factory.Services.GetRequiredService<IConfiguration>()["ConnectionStrings:DefaultConnection"]) { InitialCatalog = "ExpenseFlowEmpty" };
        builder.UseSetting("ConnectionStrings:DefaultConnection", connection.ConnectionString);
        builder.UseSetting("Seed:Enabled", "false");
        builder.UseSetting("Company:Name", "");
        builder.UseSetting("Company:Iban", "");
        builder.UseSetting("Company:EmailDomain", "");
        builder.ConfigureTestServices(s => s.AddSingleton<ILoggerProvider>(log));
    });

    private static HttpClient Browser(WebApplicationFactory<Program> app) => app.CreateClient(new WebApplicationFactoryClientOptions
    {
        BaseAddress = new Uri("https://localhost"),
        HandleCookies = true,
        AllowAutoRedirect = false,
    });

    private static async Task<HttpClient> SignInAsync(WebApplicationFactory<Program> app, string email, string password)
    {
        var client = Browser(app);
        Assert.Equal(HttpStatusCode.NoContent, (await PostAsync(client, "/api/v1/auth/login", new LoginRequest(email, password))).StatusCode);
        await ApiFactory.AddAntiforgeryAsync(client);
        return client;
    }

    private static Task<HttpResponseMessage> FirstPasswordAsync(WebApplicationFactory<Program> app, InvitationDto invitation) =>
        PostAsync(Browser(app), "/api/v1/auth/reset-password", new ResetPasswordRequest(invitation.UserId, invitation.Token, Password));

    private static Task<HttpResponseMessage> PostAsync<T>(HttpClient client, string address, T body) => client.PostAsJsonAsync(address, body, Json.Options);

    private static async Task<T> ReadAsync<T>(HttpResponseMessage answer)
    {
        Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        return (await answer.Content.ReadFromJsonAsync<T>(Json.Options))!;
    }

    /// <summary>What a person would read in the log of the server.</summary>
    private sealed class LogLines : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = [];

        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Warning;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel))
            {
                Lines.Enqueue(formatter(state, exception));
            }
        }

        public void Dispose()
        {
        }
    }
}
