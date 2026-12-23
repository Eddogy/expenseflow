using System.Net;
using ExpenseFlow.Application.Common;
using Microsoft.AspNetCore.Diagnostics;

namespace ExpenseFlow.Api.Common;

/// <summary>
/// An answer without a body (a wrong address, no sign-in). A program gets ProblemDetails as from every other error,
/// and a person who typed the address into a browser gets a page that explains what happened.
/// </summary>
public static class ApiErrorPage
{
    public static Task WriteAsync(StatusCodeContext context)
    {
        var http = context.HttpContext;
        var isPerson = !http.Request.Path.StartsWithSegments("/api")
            && http.Request.Headers.Accept.ToString().Contains("text/html", StringComparison.OrdinalIgnoreCase);

        return isPerson
            ? Results.Content(Html(http.Response.StatusCode), "text/html; charset=utf-8", statusCode: http.Response.StatusCode).ExecuteAsync(http)
            : Results.Problem(statusCode: http.Response.StatusCode).ExecuteAsync(http);
    }

    private static string Html(int status)
    {
        // The address itself is not repeated on the page: text from the address must never become part of the HTML
        var (heading, text, stamp) = status switch
        {
            StatusCodes.Status401Unauthorized or StatusCodes.Status403Forbidden =>
                (Texts.Get("This address is closed"), Texts.Get("Only the website and the mobile app can open it, after signing in."), Texts.Get("Closed")),
            StatusCodes.Status404NotFound =>
                (Texts.Get("There is nothing at this address"), Texts.Get("The address may be mistyped."), Texts.Get("Not found")),
            _ => (Texts.Get("The server could not answer"), Texts.Get("Try again in a minute."), Texts.Get("Failed")),
        };
        return ServerPage.Html(
            title: $"{status} – ExpenseFlow API",
            heading: heading,
            body: $"""
                <p>{WebUtility.HtmlEncode(text)}</p>
                <p class="links"><a href="/">{ServerPage.Text("Go to the start page of the server")}</a></p>
                """,
            slip: $"""
                {ServerPage.Line("Error code", $"{status}")}
                <p class="stamp">{WebUtility.HtmlEncode(stamp)}</p>
                """);
    }
}
