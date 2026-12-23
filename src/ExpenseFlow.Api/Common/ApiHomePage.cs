using System.Net;
using System.Reflection;
using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Api.Common;

/// <summary>Home page of the server (GET /) instead of a bare 401. It shows no data, so it is open to everyone.</summary>
public static class ApiHomePage
{
    public static void MapApiHomePage(this WebApplication app)
    {
        var docsEnabled = app.Configuration.GetValue<bool>("OpenApi:Enabled");
        var version = Version();

        app.MapGet("/", (TimeProvider time) => Results.Content(Html(version, docsEnabled, time.GetUtcNow()), "text/html; charset=utf-8"))
            .AllowAnonymous()
            .ExcludeFromDescription();
    }

    /// <summary>The version from &lt;Version&gt;, without the git mark after "+".</summary>
    private static string Version()
    {
        var informational = typeof(ApiHomePage).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "";
        return informational.Split('+')[0];
    }

    private static string Html(string version, bool docsEnabled, DateTimeOffset now)
    {
        // The current time shows that the server is alive, not a saved copy of the page
        var vilnius = TimeZoneInfo.FindSystemTimeZoneById("Europe/Vilnius");
        var local = TimeZoneInfo.ConvertTime(now, vilnius).ToString("yyyy-MM-dd HH:mm:ss");

        // A public server does not give away the addresses of its documentation
        var docs = docsEnabled
            ? Link("/scalar", "Scalar", Texts.Get("Every request with examples. You can try them in the browser."))
              + Link("/swagger", "Swagger UI", Texts.Get("The same requests in the classic view."))
              + Link("/openapi/v1.json", "openapi/v1.json", Texts.Get("The description for programs. The types of the website and the app are made from it."))
            : string.Empty;

        return ServerPage.Html(
            title: "ExpenseFlow API",
            heading: Texts.Get("The server is running"),
            underHeading: $"""<div class="status"><span class="dot"></span>ExpenseFlow API {WebUtility.HtmlEncode(version)} · {WebUtility.HtmlEncode(local)}</div>""",
            body: $"""
                <p>{Text("This address is for programs. People use the website or the mobile app, and both get their data from here after signing in.")}</p>
                <ul class="links">
                  {docs}{Link("/api/v1/health", "/api/v1/health", Texts.Get("Is everything working, the database included."))}
                </ul>
                """);
    }

    private static string Text(string english) => WebUtility.HtmlEncode(Texts.Get(english));

    private static string Link(string address, string name, string about) =>
        $"""<li><a href="{address}">{WebUtility.HtmlEncode(name)}</a><span>{WebUtility.HtmlEncode(about)}</span></li>""";
}
