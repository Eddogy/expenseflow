using System.Net;
using System.Reflection;

namespace ExpenseFlow.Api.Common;

/// <summary>Serverio pradžios puslapis (GET /) vietoj sauso 401; duomenų jame nėra, todėl jis atviras.</summary>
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

    /// <summary>Versija iš &lt;Version&gt;; git žymė po „+“ nukerpama.</summary>
    private static string Version()
    {
        var informational = typeof(ApiHomePage).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "";
        return informational.Split('+')[0];
    }

    private static string Html(string version, bool docsEnabled, DateTimeOffset now)
    {
        // Dabartinis laikas rodo, kad serveris gyvas
        var vilnius = TimeZoneInfo.FindSystemTimeZoneById("Europe/Vilnius");
        var local = TimeZoneInfo.ConvertTime(now, vilnius).ToString("yyyy-MM-dd HH:mm:ss");

        // Viešame serveryje dokumentacijos adresų neatskleidžiame
        var docs = docsEnabled
            ? """
              <h2>Dokumentacija</h2>
              <ul class="links">
                <li><a href="/scalar">Scalar</a><span>Visi API veiksmai su pavyzdžiais; galima išbandyti tiesiai naršyklėje.</span></li>
                <li><a href="/swagger">Swagger UI</a><span>Tas pats aprašas klasikiniu Swagger vaizdu.</span></li>
                <li><a href="/openapi/v1.json">openapi/v1.json</a><span>Mašinai skaitomas aprašas (OpenAPI 3); iš jo generuojami svetainės ir programėlės tipai.</span></li>
              </ul>
              """
            : """
              <h2>Dokumentacija</h2>
              <p class="muted">Viešame serveryje API aprašas išjungtas – adresų sąrašas neatskleidžiamas.</p>
              """;

        // Stiliai puslapyje, nes svetainės site.css serveriui nepasiekiamas; spalvos – kaip svetainės
        return $$"""
            <!doctype html>
            <html lang="lt">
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
                .lead { margin: 0; color: #c9dad1; }
                .status { display: inline-flex; align-items: center; gap: 8px; margin-top: 16px; color: #c9dad1; font-size: 14px; }
                .dot { width: 10px; height: 10px; border-radius: 50%; background: #3ddc97; box-shadow: 0 0 0 4px rgb(61 220 151 / 20%); }
                main { padding: 8px 24px 40px; }
                h2 { font-size: 18px; margin: 28px 0 10px; }
                .links { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--line); }
                .links li { padding: 12px 0; border-bottom: 1px solid var(--line); display: grid; gap: 2px; }
                a { color: var(--link); font-weight: 600; }
                .links span, .muted { color: var(--muted); font-size: 15px; }
                code { font-family: 'IBM Plex Mono', Consolas, monospace; font-size: 14px; }
                dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; margin: 0; }
                dt { color: var(--muted); }
                dd { margin: 0; }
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
                  <h1>ExpenseFlow API</h1>
                  <p class="lead">Serverio sąsaja (REST API), per kurią duomenis gauna svetainė ir mobilioji programėlė.</p>
                  <div class="status"><span class="dot"></span>Serveris veikia · {{WebUtility.HtmlEncode(local)}}</div>
                </div>
              </header>
              <main>
                <div class="wrap">
                  <h2>Kas čia</h2>
                  <p>Šis adresas skirtas programoms, ne žmonėms. Visi duomenys pasiekiami tik prisijungus: svetainė naudoja
                     saugų slapuką, programėlė – JWT žetoną. Be prisijungimo užklausa gauna atsakymą <code>401 Unauthorized</code>.</p>
                  <dl>
                    <dt>Versija</dt><dd>{{WebUtility.HtmlEncode(version)}}</dd>
                    <dt>Adresai</dt><dd><code>/api/v1/…</code></dd>
                    <dt>Sveikata</dt><dd><a href="/api/v1/health">/api/v1/health</a></dd>
                  </dl>
                  {{docs}}
                </div>
              </main>
            </body>
            </html>
            """;
    }
}
