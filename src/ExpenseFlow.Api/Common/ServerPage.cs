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
                body { margin: 0; min-height: 100vh; background: #0f4a37; color: #cfe2d8; font: 17px/1.55 'Sofia Sans', 'Segoe UI', system-ui, sans-serif; }
                header { background: #0a3527; }
                .wrap { max-width: 1120px; margin: 0 auto; padding-inline: 24px; }
                .brand { display: flex; align-items: center; gap: 10px; height: 60px; color: #fff; font-size: 20px; font-weight: 700; }
                .brand b { color: #3ddc97; }
                main { display: grid; gap: 40px; padding-block: 56px; }
                h1 { max-width: 12em; margin: 0 0 14px; color: #fff; font: 700 clamp(38px, 6vw, 62px)/1.02 'Sofia Sans Extra Condensed', 'Arial Narrow', 'Segoe UI', sans-serif; }
                main p { max-width: 56ch; margin: 0; }
                a { color: #3ddc97; font-weight: 600; text-underline-offset: 3px; }
                a:focus-visible { outline: 3px solid #3ddc97; outline-offset: 3px; }
                .links { display: grid; gap: 16px; margin: 32px 0 0; padding: 0; list-style: none; }
                .links span { display: block; }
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
                .slip .stamp { display: block; width: fit-content; margin: 20px auto 4px; padding: 1px 12px; border: 3px solid; border-radius: 6px; color: #b5342a; font: 800 26px/1.2 'Sofia Sans Extra Condensed', 'Arial Narrow', 'Segoe UI', sans-serif; text-transform: uppercase; transform: rotate(-6deg); }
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
                  <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true">
                    <defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64"><stop offset="0" stop-color="#3ddc97"/><stop offset=".5" stop-color="#1aae72"/><stop offset="1" stop-color="#0b7f56"/></linearGradient></defs>
                    <rect width="64" height="64" rx="16" fill="url(#g)"/>
                    <path fill="#fff" fill-rule="evenodd" d="M14 11L17 7L20 11L23 7L26 11L29 7L32 11L35 7L38 11L41 7L44 11L47 7L50 11V53L47 57L44 53L41 57L38 53L35 57L32 53L29 57L26 53L23 57L20 53L17 57L14 53Z M21 15H42V21H27V24H37V30H27V33H42V39H21Z M21 44h2v7h-2z M24 44h1v7h-1z M26 44h3v7h-3z M31 44h1v7h-1z M33 44h2v7h-2z M37 44h1v7h-1z M39 44h3v7h-3z"/>
                  </svg>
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
