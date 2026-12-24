namespace ExpenseFlow.TestBank;

/// <summary>The same protection as on the website: no foreign scripts, no frames, no guessing of file types.</summary>
public sealed class SecurityHeaders(RequestDelegate next)
{
    /// <summary>A page puts here the address it sends the person back to; see <see cref="Policy"/>.</summary>
    public const string ReturnOrigin = "return-origin";

    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            var headers = context.Response.Headers;
            headers.ContentSecurityPolicy = Policy(context.Items[ReturnOrigin] as string);
            headers.XContentTypeOptions = "nosniff";
            headers.XFrameOptions = "DENY";
            headers["Referrer-Policy"] = "no-referrer"; // the address of the page is the key to the payment
            headers.CacheControl = "no-store";
            return Task.CompletedTask;
        });
        return next(context);
    }

    // form-action also covers the redirect after a form is sent, so going back to ExpenseFlow has to be allowed by name
    private static string Policy(string? returnOrigin) =>
        $"default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self' {returnOrigin}; base-uri 'none'; frame-ancestors 'none'";
}
