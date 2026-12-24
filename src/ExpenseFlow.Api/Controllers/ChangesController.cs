using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// An answer that does not end: a line is added whenever something changes, and an expense sent from a phone appears on the
/// manager's screen by itself. Server-Sent Events and not WebSocket, because only the server has something to say here,
/// and every browser can listen without a library.
/// </summary>
[Route("api/v1/changes")]
public sealed class ChangesController(LiveChanges changes, TimeProvider time, IHostApplicationLifetime server) : ApiControllerBase
{
    public const string Path = "/api/v1/changes";

    // Quiet connections are closed on the way (nginx: after a minute), so something is said more often than that
    private static readonly TimeSpan Silence = TimeSpan.FromSeconds(25);

    // Then the browser connects again, and the server checks again whether the person may still be here
    private static readonly TimeSpan Longest = TimeSpan.FromMinutes(5);

    // One click may save several times, and a transaction ends a moment after the save
    private static readonly TimeSpan Gather = TimeSpan.FromMilliseconds(300);

    private enum Heard { Change, Nothing, End }

    /// <summary>Says "changed" whenever expenses or payments change (text/event-stream). It carries no data: ask for what you show again.</summary>
    [HttpGet]
    [EnableRateLimiting("live")]
    [Produces("text/event-stream")]
    [ProducesResponseType<string>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    public IResult Listen(CancellationToken ct)
    {
        Response.Headers["X-Accel-Buffering"] = "no"; // nginx passes every line at once instead of collecting them
        return TypedResults.ServerSentEvents(ReadAsync(ct));
    }

    private async IAsyncEnumerable<SseItem<string>> ReadAsync([EnumeratorCancellation] CancellationToken ct)
    {
        // Without this a server that is being stopped would wait for every open page
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(ct, server.ApplicationStopping);
        var until = time.GetUtcNow() + Longest;

        var next = changes.NextAsync();
        yield return Say("ready");
        while (time.GetUtcNow() < until)
        {
            switch (await WaitAsync(next, stop.Token))
            {
                case Heard.End:
                    yield break;
                case Heard.Nothing:
                    yield return Say("quiet");
                    break;
                default:
                    next = changes.NextAsync(); // before the pause, so a change during it is not lost
                    if (await WaitAsync(Task.Delay(Gather, time, stop.Token), stop.Token) == Heard.End)
                    {
                        yield break;
                    }

                    yield return Say("changed");
                    break;
            }
        }
    }

    private async Task<Heard> WaitAsync(Task task, CancellationToken stop)
    {
        try
        {
            await task.WaitAsync(Silence, time, stop);
            return Heard.Change;
        }
        catch (TimeoutException)
        {
            return Heard.Nothing;
        }
        catch (OperationCanceledException)
        {
            return Heard.End;
        }
    }

    // Browsers drop an event without any data, so there is always a "1"
    private static SseItem<string> Say(string what) => new("1", what);
}
