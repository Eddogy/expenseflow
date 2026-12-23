using System.Globalization;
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

        // Styles are in the page because the server has no access to the website's site.css; the colours are the same
        return $$"""
            <!doctype html>
            <html lang="{{CultureInfo.CurrentUICulture.TwoLetterISOLanguageName}}">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>ExpenseFlow API</title>
              <style>
                :root { color-scheme: light dark; --bg:#eef4f1; --text:#07140e; --muted:#4d6358; --line:#dce7e1; --link:#0a6b48; }
                @media (prefers-color-scheme: dark) { :root { --bg:#050b08; --text:#f3faf6; --muted:#8ea69a; --line:#1d2e26; --link:#6fe3ad; } }
                * { box-sizing: border-box; }
                body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.55 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif; }
                header { background: #0b1a14; color: #fff; padding: 28px 24px 32px; }
                .wrap { max-width: 760px; margin: 0 auto; }
                .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 20px; }
                .brand b { color: #3ddc97; }
                h1 { margin: 26px 0 6px; font-size: 32px; letter-spacing: -0.5px; }
                .status { display: inline-flex; align-items: center; gap: 8px; margin-top: 16px; color: #c9dad1; font-size: 14px; }
                .dot { position: relative; width: 10px; height: 10px; margin: 0 4px; border-radius: 50%; background: #3ddc97; }
                .dot::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; background: rgb(61 220 151 / 28%); }
                /* A slow breath of the dot: only opacity and scale change, so the browser does not redraw the page */
                @media (prefers-reduced-motion: no-preference) {
                  .dot { animation: breathe 2.8s ease-in-out infinite; }
                  .dot::after { animation: halo 2.8s ease-in-out infinite; }
                }
                @keyframes breathe { 50% { opacity: .55; } }
                @keyframes halo { 50% { opacity: .25; transform: scale(1.5); } }
                main { padding: 16px 24px 40px; }
                .links { list-style: none; padding: 0; margin: 24px 0 0; border-top: 1px solid var(--line); }
                .links li { padding: 12px 0; border-bottom: 1px solid var(--line); display: grid; gap: 2px; }
                a { color: var(--link); font-weight: 600; }
                .links span { color: var(--muted); font-size: 15px; }
              </style>
            </head>
            <body>
              <header>
                <div class="wrap">
                  <div class="brand">
                    <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true">
                      <defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64"><stop offset="0" stop-color="#3ddc97"/><stop offset=".5" stop-color="#1aae72"/><stop offset="1" stop-color="#0b7f56"/></linearGradient></defs>
                      <rect width="64" height="64" rx="16" fill="url(#g)"/>
                      <path fill="#fff" fill-rule="evenodd" d="M14 11L17 7L20 11L23 7L26 11L29 7L32 11L35 7L38 11L41 7L44 11L47 7L50 11V53L47 57L44 53L41 57L38 53L35 57L32 53L29 57L26 53L23 57L20 53L17 57L14 53Z M21 15H42V21H27V24H37V30H27V33H42V39H21Z M21 44h2v7h-2z M24 44h1v7h-1z M26 44h3v7h-3z M31 44h1v7h-1z M33 44h2v7h-2z M37 44h1v7h-1z M39 44h3v7h-3z"/>
                    </svg>
                    <span>Expense<b>Flow</b></span>
                  </div>
                  <h1>{{Text("The server is running")}}</h1>
                  <div class="status"><span class="dot"></span>ExpenseFlow API {{WebUtility.HtmlEncode(version)}} · {{WebUtility.HtmlEncode(local)}}</div>
                </div>
              </header>
              <main>
                <div class="wrap">
                  <p>{{Text("This address is for programs. People use the website or the mobile app, and both get their data from here after signing in.")}}</p>
                  <ul class="links">
                    {{docs}}{{Link("/api/v1/health", "/api/v1/health", Texts.Get("Is everything working, the database included."))}}
                  </ul>
                </div>
              </main>
            </body>
            </html>
            """;
    }

    private static string Text(string english) => WebUtility.HtmlEncode(Texts.Get(english));

    private static string Link(string address, string name, string about) =>
        $"""<li><a href="{address}">{WebUtility.HtmlEncode(name)}</a><span>{WebUtility.HtmlEncode(about)}</span></li>""";
}
