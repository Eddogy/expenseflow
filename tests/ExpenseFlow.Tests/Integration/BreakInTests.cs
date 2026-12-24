using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.RegularExpressions;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Somebody tries every door. The list of doors is read from the running server, so a new address cannot be forgotten here:
// it is closed, or the test asks to write down on purpose that it is open.
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed partial class BreakInTests(ApiFactory factory)
{
    private const string Paulius = "paulius.jankauskas@logitera.lt"; // an ordinary employee

    /// <summary>Open to a person who has not signed in. Each has its own protection: a limit of attempts, a code, a one-time token.</summary>
    private static readonly string[] OpenDoors =
    [
        "GET api/v1/auth/company",
        "GET api/v1/auth/company/back",
        "GET api/v1/auth/company/done",
        "GET api/v1/auth/company/phone",
        "GET api/v1/setup",
        "POST api/v1/auth/company/token",
        "POST api/v1/auth/login",
        "POST api/v1/auth/logout",
        "POST api/v1/auth/refresh",
        "POST api/v1/auth/register",
        "POST api/v1/auth/reset-password",
        "POST api/v1/auth/revoke",
        "POST api/v1/auth/token",
        "POST api/v1/setup",
        "POST api/v1/setup/company",
    ];

    private sealed record Door(string Method, string Route, EndpointMetadataCollection About)
    {
        public bool IsOpen => About.GetMetadata<IAllowAnonymous>() is not null;

        public override string ToString() => $"{Method} {Route}";
    }

    private List<Door> Doors() =>
    [
        .. factory.Services.GetServices<EndpointDataSource>().SelectMany(source => source.Endpoints).OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<ControllerActionDescriptor>() is not null)
            .SelectMany(e => e.Metadata.GetRequiredMetadata<HttpMethodMetadata>().HttpMethods
                .Select(method => new Door(method, e.RoutePattern.RawText!.TrimStart('/'), e.Metadata)))
            .DistinctBy(door => door.ToString())
            .OrderBy(door => door.ToString(), StringComparer.Ordinal),
    ];

    /// <summary>A request that knocks: every {id} in the address becomes the given number.</summary>
    private static async Task<HttpResponseMessage> AskAsync(HttpClient client, Door door, string id = "1")
    {
        using var request = new HttpRequestMessage(new HttpMethod(door.Method), "/" + RouteValue().Replace(door.Route, id));
        if (door.Method is "POST" or "PUT" or "PATCH")
        {
            var takesFiles = door.About.GetMetadata<ConsumesAttribute>()?.ContentTypes.Contains("multipart/form-data") == true;
            request.Content = takesFiles
                ? new MultipartFormDataContent { { new StringContent("x"), "file", "x.jpg" } }
                : new StringContent("{}", Encoding.UTF8, "application/json");
        }

        return await client.SendAsync(request);
    }

    private static async Task<HttpStatusCode> KnockAsync(HttpClient client, Door door, string id = "1")
    {
        using var answer = await AskAsync(client, door, id);
        return answer.StatusCode;
    }

    [GeneratedRegex(@"\{[^}]+\}")]
    private static partial Regex RouteValue();

    [Fact]
    public void OnlyTheseDoorsAreOpen() =>
        Assert.Equal(OpenDoors, Doors().Where(door => door.IsOpen).Select(door => door.ToString()));

    [Fact]
    public async Task Stranger_GetsNowhereElse()
    {
        var stranger = factory.CreateBrowserClient();
        var doors = Doors().Where(door => !door.IsOpen).ToList();
        Assert.True(doors.Count > 60, $"Only {doors.Count} addresses were found.");

        foreach (var door in doors)
        {
            Assert.Equal((door.ToString(), HttpStatusCode.Unauthorized), (door.ToString(), await KnockAsync(stranger, door)));
        }
    }

    // Another website can make the browser send a request with our cookie, but it cannot add the header
    [Fact]
    public async Task AnotherWebsite_CannotChangeAnything_WithTheCookieOfAPerson()
    {
        // Three people, so that every address is open to at least one of them and a refusal because of rights hides nothing
        var people = new List<HttpClient>();
        foreach (var name in new[] { "egle.petrauskiene", "gabija.zukauskiene", "lukas.butkus" })
        {
            var browser = factory.CreateBrowserClient();
            (await browser.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest($"{name}@logitera.lt", ApiFactory.DemoPassword))).EnsureSuccessStatusCode();
            people.Add(browser);
        }

        foreach (var door in Doors().Where(d => d.Method != "GET" && d.About.GetMetadata<SkipAntiforgeryAttribute>() is null))
        {
            var refusals = 0;
            foreach (var person in people)
            {
                using var answer = await AskAsync(person, door);
                if (answer.StatusCode != HttpStatusCode.Forbidden)
                {
                    // The words matter: an empty form is a 400 too, but it would mean that the request was let in
                    Assert.Contains("security token", await answer.Content.ReadAsStringAsync(), StringComparison.Ordinal);
                    refusals++;
                }
            }

            Assert.True(refusals > 0, $"{door} is closed to all three.");
        }

        // Whatever has no such check must not need the cookie either
        Assert.All(Doors().Where(d => d.About.GetMetadata<SkipAntiforgeryAttribute>() is not null), door => Assert.True(door.IsOpen, door.ToString()));
    }

    // The number in the address is easy to change: somebody else's expense must look as if it did not exist
    [Fact]
    public async Task Employee_ChangesTheNumberInTheAddress_AndGetsNothing()
    {
        var worker = await factory.LoginBrowserAsync(Paulius);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
        var foreign = await db.Expenses.AsNoTracking().Include(e => e.Receipts)
            .Where(e => e.Employee!.Email != Paulius && e.Receipts.Any()).OrderBy(e => e.Id).FirstAsync();

        foreach (var door in Doors().Where(d => d.Route.Contains('{') && !d.IsOpen))
        {
            var id = door.Route.Contains("receipt", StringComparison.OrdinalIgnoreCase) && !door.Route.Contains("expenses", StringComparison.OrdinalIgnoreCase)
                ? foreign.Receipts.First().Id
                : foreign.Id;
            var answer = await KnockAsync(worker, door, id.ToString());

            Assert.True((int)answer is >= 400 and < 500, $"{door} answered {answer}.");
        }

        var after = await db.Expenses.AsNoTracking().Include(e => e.Receipts).SingleAsync(e => e.Id == foreign.Id);
        Assert.Equal(foreign.RowVersion, after.RowVersion); // the database changes it with every change of the row
        Assert.Equal(foreign.Receipts.Count, after.Receipts.Count);
    }
}
