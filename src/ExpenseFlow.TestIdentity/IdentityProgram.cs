using System.Text.Encodings.Web;
using System.Text.Unicode;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.WebEncoders;
using OpenIddict.Server;
using static OpenIddict.Abstractions.OpenIddictConstants;
using static OpenIddict.Server.OpenIddictServerEvents;

namespace ExpenseFlow.TestIdentity;

/// <summary>
/// The accounts of a company: shows who can be chosen and tells ExpenseFlow who it was, in the way Microsoft and Google do it
/// (OpenID Connect, a code with PKCE). A class with a name, because the tests also know the Program of the API.
/// </summary>
public sealed class IdentityProgram
{
    private IdentityProgram()
    {
    }

    public static void Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        var isDevelopment = builder.Environment.IsDevelopment();

        builder.Services.AddOptions<IdentityOptions>()
            .Bind(builder.Configuration.GetSection(IdentityOptions.Section))
            .Validate(o => o.ClientSecret.Length >= 16 || isDevelopment, "Identity:ClientSecret is missing or shorter than 16 characters.")
            .Validate(o => Uri.TryCreate(o.PublicUrl, UriKind.Absolute, out _), "Identity:PublicUrl must be a full address.")
            .Validate(o => o.ReturnUrls.Count > 0, "Identity:ReturnUrls is empty: people could not come back.")
            .ValidateOnStart();

        builder.Services.AddSingleton<Rules>();
        builder.Services.AddOpenIddict().AddServer(server =>
        {
            server.SetAuthorizationEndpointUris("connect/authorize").SetTokenEndpointUris("connect/token");
            server.AllowAuthorizationCodeFlow().RequireProofKeyForCodeExchange();
            server.RegisterScopes(Scopes.Email, Scopes.Profile);
            // New keys on every start: nobody's session depends on them, and there is no file with a secret
            server.AddEphemeralEncryptionKey().AddEphemeralSigningKey();
            // Without a database: there is one program and a few accounts, all in the code
            server.EnableDegradedMode();
            server.AddEventHandler<ValidateAuthorizationRequestContext>(handler => handler.UseSingletonHandler<Rules>());
            server.AddEventHandler<ValidateTokenRequestContext>(handler => handler.UseSingletonHandler<Rules>());
            server.UseAspNetCore()
                .EnableAuthorizationEndpointPassthrough() // our own page asks who it is
                .DisableTransportSecurityRequirement();   // a test service on this computer has no certificate
        });
        builder.Services.AddOptions<OpenIddictServerOptions>()
            .Configure<IOptions<IdentityOptions>>((server, own) => server.Issuer = new Uri(own.Value.PublicUrl));

        builder.Services.AddRazorPages();
        builder.Services.AddAntiforgery(o => o.Cookie.Name = "TestIdentity.Antiforgery");
        // Lithuanian letters stay readable in the source of the page instead of turning into codes
        builder.Services.Configure<WebEncoderOptions>(o => o.TextEncoderSettings = new TextEncoderSettings(UnicodeRanges.All));

        var app = builder.Build();
        app.UseMiddleware<SecurityHeaders>();
        app.UseStatusCodePagesWithReExecute("/not-found");
        app.UseStaticFiles();
        app.UseRouting();
        app.UseAuthentication();
        app.UseAntiforgery();
        app.MapRazorPages();
        app.MapGet("/health", () => "ok");
        app.Run();
    }
}
