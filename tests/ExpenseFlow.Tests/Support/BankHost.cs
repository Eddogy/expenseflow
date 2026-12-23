using System.Text.RegularExpressions;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure.Bank;
using ExpenseFlow.TestBank;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Support;

/// <summary>The real test bank, running inside the tests, with a clock the test can move.</summary>
public sealed partial class BankHost : WebApplicationFactory<BankProgram>
{
    public const string ApiKey = "a-key-only-for-tests";
    public const string ReturnUrl = "https://expenses.test/payments/orders";

    public FakeTimeProvider Time { get; } = new(DateTimeOffset.UtcNow);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Bank:ApiKey", ApiKey);
        builder.ConfigureTestServices(services => services.Replace(ServiceDescriptor.Singleton<TimeProvider>(Time)));
    }

    /// <summary>The same gateway the server uses, only the network between them is in memory.</summary>
    public TestBankGateway Gateway(string apiKey = ApiKey)
    {
        var http = new HttpClient(Server.CreateHandler()) { BaseAddress = Server.BaseAddress };
        http.DefaultRequestHeaders.Authorization = new("Bearer", apiKey);
        return new TestBankGateway(http,
            Options.Create(new ExpenseFlow.Infrastructure.Bank.BankOptions { BaseUrl = "http://bank.test", ReturnUrl = ReturnUrl }),
            Options.Create(new CompanyOptions { Name = "Logitera, UAB", Iban = "LT781000022202000300" }),
            NullLogger<TestBankGateway>.Instance);
    }

    /// <summary>What a person does on the page of the bank: opens the link, chooses how it ends, presses a button.</summary>
    /// <returns>The address the browser is sent to.</returns>
    public async Task<string?> PressAsync(string confirmUrl, string button, string scenario = "paid")
    {
        using var browser = CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });
        var address = new Uri(confirmUrl).PathAndQuery;
        var page = await browser.GetStringAsync(address);
        var token = AntiforgeryToken().Match(page).Groups["value"].Value;

        using var form = new FormUrlEncodedContent(new Dictionary<string, string> { ["__RequestVerificationToken"] = token, ["scenario"] = scenario });
        using var answer = await browser.PostAsync($"{address.Split('?')[0]}?handler={button}", form);
        return answer.Headers.Location?.ToString();
    }

    [GeneratedRegex("name=\"__RequestVerificationToken\"[^>]* value=\"(?<value>[^\"]+)\"")]
    private static partial Regex AntiforgeryToken();
}
