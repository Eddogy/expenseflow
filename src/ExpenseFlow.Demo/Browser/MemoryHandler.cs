using System.Net;

namespace ExpenseFlow.Demo.Browser;

/// <summary>Lets an ordinary HttpClient talk to a server in memory. This is how the API reaches the bank.</summary>
public sealed class MemoryHandler(MemoryServer server) : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var body = request.Content is null ? [] : await request.Content.ReadAsByteArrayAsync(cancellationToken);
        var headers = request.Headers.Concat(request.Content?.Headers.AsEnumerable() ?? [])
            .Select(h => KeyValuePair.Create(h.Key, string.Join(", ", h.Value)));

        var answer = await server.AnswerAsync(new MemoryRequest(
            request.Method.Method, string.Empty, request.RequestUri!.AbsolutePath, request.RequestUri.Query, headers, body));

        var response = new HttpResponseMessage((HttpStatusCode)answer.Status) { Content = new ByteArrayContent(answer.Body), RequestMessage = request };
        foreach (var (name, values) in answer.Headers)
        {
            if (!response.Headers.TryAddWithoutValidation(name, values.AsEnumerable()))
            {
                response.Content.Headers.TryAddWithoutValidation(name, values.AsEnumerable());
            }
        }

        return response;
    }
}
