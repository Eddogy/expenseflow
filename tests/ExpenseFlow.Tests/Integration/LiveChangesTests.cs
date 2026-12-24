using System.Net;
using System.Net.Http.Json;
using System.Net.ServerSentEvents;
using ExpenseFlow.Api.Controllers;

namespace ExpenseFlow.Tests.Integration;

// An expense sent by one person appears on the screen of another without refreshing the page.

[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class LiveChangesTests(ApiFactory factory)
{
    private const string Paulius = "paulius.jankauskas@logitera.lt";
    private const string Egle = "egle.petrauskiene@logitera.lt";

    private static Task<HttpResponseMessage> ListenAsync(HttpClient client) =>
        client.GetAsync(ChangesController.Path, HttpCompletionOption.ResponseHeadersRead, TestContext.Current.CancellationToken);

    [Fact]
    public async Task ManagerHears_WhenAnEmployeeSubmits_ButNotWhat()
    {
        using var patience = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        patience.CancelAfter(TimeSpan.FromSeconds(20)); // the answer never ends by itself
        var employee = await factory.LoginBrowserAsync(Paulius);
        var manager = await factory.LoginBrowserAsync(Egle);
        using var answer = await ListenAsync(manager);
        await using var lines = await answer.Content.ReadAsStreamAsync(patience.Token);
        await using var heard = SseParser.Create(lines).EnumerateAsync(patience.Token).GetAsyncEnumerator(patience.Token);

        Assert.True(await heard.MoveNextAsync());
        Assert.Equal("ready", heard.Current.EventType);
        Assert.Equal("text/event-stream", answer.Content.Headers.ContentType?.MediaType);

        var created = await employee.PostAsJsonAsync("/api/v1/expenses", await ExpenseApiTests.ValidRequestAsync(employee, 17.31m, "LIVE-0001"), Json.Options, patience.Token);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        do
        {
            Assert.True(await heard.MoveNextAsync());
        }
        while (heard.Current.EventType == "quiet");
        Assert.Equal(("changed", "1"), (heard.Current.EventType, heard.Current.Data)); // no number, no name, no amount
    }

    [Fact]
    public async Task OnePerson_CannotHoldAllTheConnections()
    {
        var client = await factory.LoginBrowserAsync("lukas.butkus@logitera.lt");
        var open = new List<HttpResponseMessage>();
        try
        {
            for (var i = 0; i < 8; i++)
            {
                open.Add(await ListenAsync(client));
            }

            Assert.All(open, o => Assert.Equal(HttpStatusCode.OK, o.StatusCode));
            using var oneTooMany = await ListenAsync(client);
            Assert.Equal(HttpStatusCode.TooManyRequests, oneTooMany.StatusCode);
        }
        finally
        {
            open.ForEach(o => o.Dispose());
        }
    }
}
