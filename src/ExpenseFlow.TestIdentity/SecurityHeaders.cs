using Microsoft.Extensions.Options;

namespace ExpenseFlow.TestIdentity;

/// <summary>The same protection as on the website: no foreign scripts, no frames, no guessing of file types.</summary>
public sealed class SecurityHeaders(RequestDelegate next, IOptions<IdentityOptions> options)
{
    // form-action also covers the redirect after a form is sent, so going back to ExpenseFlow has to be allowed by name
    private readonly string _policy =
        $"default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self' {string.Join(' ', options.Value.ReturnUrls.Select(Origin).Distinct())}; "
        + "base-uri 'none'; frame-ancestors 'none'";

    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            var headers = context.Response.Headers;
            headers.ContentSecurityPolicy = _policy;
            headers.XContentTypeOptions = "nosniff";
            headers.XFrameOptions = "DENY";
            headers["Referrer-Policy"] = "no-referrer";
            headers.CacheControl = "no-store";
            return Task.CompletedTask;
        });
        return next(context);
    }

    private static string Origin(string address) => new Uri(address).GetLeftPart(UriPartial.Authority);
}
