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
        var (heading, text) = status switch
        {
            StatusCodes.Status401Unauthorized or StatusCodes.Status403Forbidden =>
                (Texts.Get("This address is closed"), Texts.Get("Only the website and the mobile app can open it, after signing in.")),
            StatusCodes.Status404NotFound =>
                (Texts.Get("There is nothing at this address"), Texts.Get("The address may be mistyped.")),
            _ => (Texts.Get("The server could not answer"), Texts.Get("Try again in a minute.")),
        };
        return ServerPage.Html(
            title: $"{status} – ExpenseFlow API",
            heading: heading,
            underHeading: $"""<div class="status">{WebUtility.HtmlEncode(Texts.Get("Error code: {0}", status))}</div>""",
            body: $"""
                <p>{WebUtility.HtmlEncode(text)}</p>
                <p><a href="/">{WebUtility.HtmlEncode(Texts.Get("Go to the start page of the server"))}</a></p>
                """);
    }
}
