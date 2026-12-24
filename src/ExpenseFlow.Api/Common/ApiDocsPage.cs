using System.Globalization;
using ExpenseFlow.Application.Common;
using Scalar.AspNetCore;

namespace ExpenseFlow.Api.Common;

/// <summary>
/// /scalar: the description of the API for a person, in the colours of the website.
/// Everything that would send the reader or the description to another company is off: fonts, statistics, AI and sharing.
/// </summary>
public static class ApiDocsPage
{
    public static void Configure(ScalarOptions page)
    {
        page.Title = $"{Texts.Get("Description of the API")} – ExpenseFlow";
        page.Favicon = "data:image/svg+xml," + Uri.EscapeDataString(ServerPage.LogoMark);
        page.Theme = ScalarTheme.None;
        page.DefaultFonts = false;
        page.Telemetry = false;
        page.HideClientButton = true;
        page.HideDeveloperTools().DisableAgent().DisableMcp();
        page.DefaultHttpClient = new(ScalarTarget.Shell, ScalarClient.Curl);
        page.HeaderContent = $"""
            <header class="bar"><a href="/">{ServerPage.LogoMark}<span>Expense<b>Flow</b> API</span></a></header>
            """;
        page.CustomCss = Css;
    }

    private const string Css = """
        :root { --scalar-custom-header-height: 60px; --scalar-font: 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif; --scalar-font-code: 'IBM Plex Mono', Consolas, 'Liberation Mono', monospace; --scalar-radius: 6px; --scalar-radius-lg: 9px; --scalar-radius-xl: 12px; }
        .bar { position: sticky; top: 0; z-index: 10; background: #040a07; font: 700 20px/1 'IBM Plex Sans', 'Segoe UI', sans-serif; }
        .bar a { display: flex; align-items: center; gap: 10px; height: 60px; padding-inline: 20px; color: #fff; text-decoration: none; }
        .bar a:focus-visible { outline: 3px solid #3ddc97; outline-offset: -6px; }
        .bar b { color: #3ddc97; }
        .light-mode { --scalar-color-1: #0c1a14; --scalar-color-2: #45574e; --scalar-color-3: #5c6d64; --scalar-color-accent: #0a6e4b; --scalar-background-1: #ffffff; --scalar-background-2: #f3f5f4; --scalar-background-3: #e3ebe7; --scalar-background-accent: #e3f3eb; --scalar-border-color: #dde4e0; --scalar-button-1: #0a6e4b; --scalar-button-1-color: #ffffff; --scalar-button-1-hover: #085a3d; --scalar-color-green: #0a6e4b; --scalar-color-blue: #1f5f8b; --scalar-color-orange: #8a5a10; --scalar-color-red: #b5342a; --scalar-color-yellow: #8a5a10; --scalar-color-purple: #6a4b9a; }
        .dark-mode { --scalar-color-1: #f1f7f4; --scalar-color-2: #b4c6bd; --scalar-color-3: #8fa398; --scalar-color-accent: #3ddc97; --scalar-background-1: #07110d; --scalar-background-2: #101d17; --scalar-background-3: #20342a; --scalar-background-accent: #12281e; --scalar-border-color: #1f3028; --scalar-button-1: #3ddc97; --scalar-button-1-color: #03140c; --scalar-button-1-hover: #6fe8b4; --scalar-color-green: #3ddc97; --scalar-color-blue: #8cc3ea; --scalar-color-orange: #e3b567; --scalar-color-red: #f0948a; --scalar-color-yellow: #e3b567; --scalar-color-purple: #c0a8e6; }
        """;
}
