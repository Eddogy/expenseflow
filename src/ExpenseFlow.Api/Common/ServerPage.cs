using System.Globalization;
using System.Net;
using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Api.Common;

/// <summary>
/// The few pages that the server itself shows to a person: its home page and an error.
/// They look like the website: words on a green desk and a till receipt next to them.
/// </summary>
public static class ServerPage
{
    /// <summary>The logo: a receipt on a green tile. It is drawn in the page, so the server needs no files for it.</summary>
    public const string LogoMark = """
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 64 64" aria-hidden="true">
          <defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64"><stop offset="0" stop-color="#3ddc97"/><stop offset=".5" stop-color="#1aae72"/><stop offset="1" stop-color="#0b7f56"/></linearGradient></defs>
          <rect width="64" height="64" rx="15" fill="url(#g)"/>
          <g transform="rotate(-8 32 32)">
            <path fill="#064a31" opacity=".42" transform="translate(3.5 3)" d="M16 11a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v40.5l-4 5-4-5-4 5-4-5-4 5-4-5-4 5-4-5Z"/>
            <path fill="#fff" d="M16 11a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v40.5l-4 5-4-5-4 5-4-5-4 5-4-5-4 5-4-5Z"/>
            <path fill="#0b7f56" d="M22.5 14.5h19v5h-14v3.5h11v5h-11v3.5h14.5v5h-19.5Z"/>
            <rect fill="#0b7f56" opacity=".5" x="22.5" y="41" width="10" height="4" rx="1.4"/>
            <rect fill="#0b7f56" x="35.5" y="41" width="6" height="4" rx="1.4"/>
          </g>
        </svg>
        """;

    /// <param name="title">The title of the browser tab, plain text.</param>
    /// <param name="heading">The heading, plain text.</param>
    /// <param name="body">HTML that is already safe.</param>
    /// <param name="slip">The lines of the receipt: HTML that is already safe.</param>
    public static string Html(string title, string heading, string body, string slip)
    {
        // Styles are in the page because the server has no access to the website's styles and fonts; the colours are the same
        return $$"""
            <!doctype html>
            <html lang="{{CultureInfo.CurrentUICulture.TwoLetterISOLanguageName}}">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>{{WebUtility.HtmlEncode(title)}}</title>
              <style>
                * { box-sizing: border-box; }
                body { margin: 0; min-height: 100vh; background: #0a1712; color: #c9dad1; font: 17px/1.55 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif; }
                header { background: #040a07; }
                .wrap { max-width: 1120px; margin: 0 auto; padding-inline: 24px; }
                .brand { display: flex; align-items: center; gap: 10px; height: 60px; color: #fff; font-size: 20px; font-weight: 700; }
                .brand b { color: #3ddc97; }
                main { display: grid; gap: 40px; padding-block: 56px; }
                h1 { max-width: 12em; margin: 0 0 14px; color: #fff; font: 700 clamp(32px, 5vw, 48px)/1.1 'IBM Plex Sans', 'Segoe UI', sans-serif; }
                main p { max-width: 56ch; margin: 0; }
                a { color: #3ddc97; font-weight: 600; text-underline-offset: 3px; }
                a:focus-visible { outline: 3px solid #3ddc97; outline-offset: 3px; }
                .links { display: grid; gap: 16px; margin: 32px 0 0; padding: 0; list-style: none; }
                .links span { display: block; }
                .button { display: inline-block; padding: 13px 24px; border-radius: 9px; background: #3ddc97; color: #03140c; font-weight: 700; text-decoration: none; }
                /* The receipt is torn at the bottom: a mask cuts the teeth */
                .slip {
                  position: relative; width: min(100%, 320px); padding: 28px 24px 40px; background: #fffefb; color: #1f2b25;
                  font: 15px/1.5 'IBM Plex Mono', Consolas, 'Liberation Mono', monospace; transform: rotate(2deg);
                  --cut: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% 100% / 14px 51% repeat-x, linear-gradient(#000 0 0) top / 100% 51% no-repeat;
                  -webkit-mask: var(--cut); mask: var(--cut);
                }
                .slip p { display: flex; justify-content: space-between; gap: 12px; }
                .slip .shop { justify-content: center; font-weight: 700; text-align: center; }
                .slip .total { font-size: 20px; font-weight: 700; }
                .slip hr { margin: 12px 0; border: 0; border-top: 1px dashed #8a968f; }
                .bars { height: 44px; margin: 18px 16px 0; background: repeating-linear-gradient(90deg, currentColor 0 2px, #0000 2px 4px, currentColor 4px 5px, #0000 5px 9px, currentColor 9px 12px, #0000 12px 14px); }
                .slip .stamp { display: block; width: fit-content; margin: 20px auto 4px; padding: 1px 12px; border: 3px solid; border-radius: 6px; color: #b5342a; font: 800 26px/1.2 'IBM Plex Sans', 'Segoe UI', sans-serif; text-transform: uppercase; transform: rotate(-6deg); }
                .on { display: inline-flex; align-items: center; gap: 9px; }
                .dot { width: 11px; height: 11px; border-radius: 50%; background: #12a56c; }
                /* A slow breath of the dot: only its opacity changes, so the browser does not redraw the page */
                @media (prefers-reduced-motion: no-preference) { .dot { animation: breathe 2.8s ease-in-out infinite; } }
                @keyframes breathe { 50% { opacity: .35; } }
                @media (min-width: 860px) { main { grid-template-columns: minmax(0, 1fr) 320px; align-items: start; gap: 80px; padding-block: 88px; } }
              </style>
            </head>
            <body>
              <header>
                <div class="wrap brand">
                  {{LogoMark}}
                  <span>Expense<b>Flow</b></span>
                </div>
              </header>
              <main class="wrap">
                <div>
                  <h1>{{WebUtility.HtmlEncode(heading)}}</h1>
                  {{body}}
                </div>
                <div class="slip">
                  <p class="shop">EXPENSEFLOW API</p>
                  <hr>
                  {{slip}}
                </div>
              </main>
            </body>
            </html>
            """;
    }

    /// <summary>A translated sentence that is safe to put into HTML.</summary>
    public static string Text(string english) => WebUtility.HtmlEncode(Texts.Get(english));

    /// <summary>One line of the receipt: a label on the left and its value on the right.</summary>
    public static string Line(string english, string value) => $"<p><span>{Text(english)}</span><span>{WebUtility.HtmlEncode(value)}</span></p>";
}
