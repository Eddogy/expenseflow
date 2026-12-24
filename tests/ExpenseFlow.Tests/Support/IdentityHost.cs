using System.Net;
using System.Text.RegularExpressions;
using ExpenseFlow.TestIdentity;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ExpenseFlow.Tests.Support;

/// <summary>The accounts of the company (what Microsoft is in real life), running inside the tests.</summary>
public sealed partial class IdentityHost : WebApplicationFactory<IdentityProgram>
{
    public const string Address = "http://accounts.test";
    public const string ClientSecret = "a-secret-only-for-tests";
    public const string ReturnUrl = "https://localhost/api/v1/auth/company/callback";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Identity:PublicUrl", Address);
        builder.UseSetting("Identity:ClientSecret", ClientSecret);
        builder.UseSetting("Identity:ReturnUrls:0", ReturnUrl);
    }

    /// <summary>What a person does on the page: opens it and presses an account. No number – goes back without signing in.</summary>
    /// <returns>The address the browser is sent to.</returns>
    public async Task<Uri> ChooseAsync(Uri question, string account)
    {
        using var browser = CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri(Address),
            AllowAutoRedirect = false,
            HandleCookies = true,
        });
        var page = await browser.GetStringAsync(question);
        var fields = HiddenField().Matches(page)
            .Select(field => KeyValuePair.Create(field.Groups["name"].Value, WebUtility.HtmlDecode(field.Groups["value"].Value)))
            .Append(KeyValuePair.Create("account", account));

        using var form = new FormUrlEncodedContent(fields);
        using var answer = await browser.PostAsync("/connect/authorize", form);
        return answer.Headers.Location ?? throw new InvalidOperationException(await answer.Content.ReadAsStringAsync());
    }

    [GeneratedRegex("<input (?:name=\"(?<name>[^\"]+)\" type=\"hidden\"|type=\"hidden\" name=\"(?<name>[^\"]+)\") value=\"(?<value>[^\"]*)\"")]
    private static partial Regex HiddenField();
}
