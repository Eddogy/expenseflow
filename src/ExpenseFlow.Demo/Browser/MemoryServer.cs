using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Http.Features;

namespace ExpenseFlow.Demo.Browser;

public sealed record MemoryRequest(
    string Method, string PathBase, string Path, string Query, IEnumerable<KeyValuePair<string, string>> Headers, byte[] Body);

public sealed record MemoryAnswer(int Status, IHeaderDictionary Headers, byte[] Body);

/// <summary>
/// Takes the place of Kestrel. A browser cannot listen to a network, so requests come as ordinary method calls;
/// everything after that (routing, signing in, controllers) is the same as on a real server.
/// </summary>
public sealed class MemoryServer : IServer
{
    private Func<IFeatureCollection, ResponseStart, Task>? _handle;

    public IFeatureCollection Features { get; } = new FeatureCollection();

    public Task StartAsync<TContext>(IHttpApplication<TContext> application, CancellationToken cancellationToken) where TContext : notnull
    {
        _handle = async (features, response) =>
        {
            var context = application.CreateContext(features);
            Exception? failure = null;
            try
            {
                await application.ProcessRequestAsync(context);
                await response.RunAsync(); // headers and cookies that are added at the last moment
            }
            catch (Exception ex)
            {
                failure = ex;
                throw;
            }
            finally
            {
                application.DisposeContext(context, failure);
            }
        };
        return Task.CompletedTask;
    }

    public async Task<MemoryAnswer> AnswerAsync(MemoryRequest request)
    {
        var headers = new HeaderDictionary { ["Host"] = "demo" };
        foreach (var (name, value) in request.Headers)
        {
            headers[name] = value;
        }

        headers.ContentLength = request.Body.Length > 0 ? request.Body.Length : null;

        var body = new MemoryStream();
        var response = new ResponseStart();
        var features = new FeatureCollection();
        features.Set<IHttpRequestFeature>(new HttpRequestFeature
        {
            Method = request.Method,
            Scheme = "https", // nothing leaves the browser, so it is as safe as https, and the cookies are marked the same way
            Protocol = "HTTP/1.1",
            PathBase = request.PathBase,
            Path = request.Path,
            QueryString = request.Query,
            Headers = headers,
            Body = new MemoryStream(request.Body),
        });
        features.Set<IHttpRequestBodyDetectionFeature>(new BodyDetection(request.Body.Length > 0));
        features.Set<IHttpResponseFeature>(response);
        features.Set<IHttpResponseBodyFeature>(new StreamResponseBodyFeature(body));

        await (_handle ?? throw new InvalidOperationException("The server has not started."))(features, response);
        return new MemoryAnswer(response.StatusCode, response.Headers, body.ToArray());
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    public void Dispose()
    {
        // Nothing is open
    }

    private sealed record BodyDetection(bool CanHaveBody) : IHttpRequestBodyDetectionFeature;

    /// <summary>
    /// The whole answer stays in memory until it is complete, so it never "starts": an error can still replace all of it.
    /// </summary>
    private sealed class ResponseStart : HttpResponseFeature
    {
        private readonly Stack<(Func<object, Task> Action, object State)> _beforeStart = new();

        public override void OnStarting(Func<object, Task> callback, object state) => _beforeStart.Push((callback, state));

        public async Task RunAsync()
        {
            while (_beforeStart.TryPop(out var step))
            {
                await step.Action(step.State);
            }
        }
    }
}
