using ExpenseFlow.Api.Auth;
using ExpenseFlow.Api.Controllers;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;

namespace ExpenseFlow.Api.Common;

/// <summary>
/// Signing in with the company account. The library does the conversation (OpenID Connect: a code with PKCE, checked signatures);
/// what an account may do here is decided by <see cref="CompanySignIn"/>.
/// </summary>
public static class CompanySignInSetup
{
    public const string Scheme = "Company";

    // Accounts of any company in the world: a stranger could give himself the email of our director
    private static readonly string[] ForEverybody = ["/common", "/organizations", "/consumers"];

    public static IServiceCollection AddCompanySignIn(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<CompanySignInOptions>(configuration.GetSection(CompanySignInOptions.Section));
        services.AddSingleton<AppSignInCodes>();
        services.AddScoped<CompanySignIn>();

        var options = configuration.GetSection(CompanySignInOptions.Section).Get<CompanySignInOptions>() ?? new CompanySignInOptions();
        if (!options.IsSet)
        {
            return services;
        }

        Check(options);
        services.AddAuthentication().AddOpenIdConnect(Scheme, o =>
        {
            o.Authority = options.Authority;
            o.ClientId = options.ClientId;
            o.ClientSecret = options.ClientSecret;
            o.CallbackPath = "/api/v1/auth/company/callback";
            o.SignInScheme = IdentityConstants.ExternalScheme; // for five minutes, until we find out who it is here
            o.ResponseType = OpenIdConnectResponseType.Code;
            o.ResponseMode = OpenIdConnectResponseMode.Query;  // an ordinary link back, so Lax cookies are enough
            o.UsePkce = true;
            o.MapInboundClaims = false;
            o.Scope.Clear();
            o.Scope.Add("openid");
            o.Scope.Add("profile");
            o.Scope.Add("email");
            o.RequireHttpsMetadata = options.Authority.StartsWith("https://", StringComparison.OrdinalIgnoreCase);

            // Only this browser can finish what it has started
            foreach (var cookie in new[] { o.CorrelationCookie, o.NonceCookie })
            {
                cookie.SameSite = SameSiteMode.Lax;
                cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
            }

            o.CorrelationCookie.Name = "ExpenseFlow.Company.";
            o.NonceCookie.Name = "ExpenseFlow.CompanyNonce.";

            if (options.InternalUrl.Length > 0)
            {
                o.BackchannelHttpHandler = new InternalAddress(new Uri(options.Authority), new Uri(options.InternalUrl));
            }

            o.Events.OnRedirectToIdentityProvider = context =>
            {
                context.ProtocolMessage.UiLocales = context.Properties.GetString(CompanySignInController.Language);
                context.ProtocolMessage.Prompt = context.Properties.GetString(CompanySignInController.Prompt);
                if (options.SiteUrl.Length > 0)
                {
                    context.ProtocolMessage.RedirectUri = options.SiteUrl.TrimEnd('/') + o.CallbackPath;
                }

                return Task.CompletedTask;
            };

            // The person pressed "cancel" there
            o.Events.OnAccessDenied = context =>
            {
                context.Response.Redirect(CompanySignInController.WayBack(context.Properties, CompanySignInProblem.Cancelled));
                context.HandleResponse();
                return Task.CompletedTask;
            };

            // Came back too late, in another browser, or the settings do not fit
            o.Events.OnRemoteFailure = context =>
            {
                context.HttpContext.RequestServices.GetRequiredService<ILogger<CompanySignIn>>()
                    .LogWarning(context.Failure, "The company account did not work.");
                context.Response.Redirect(CompanySignInController.WayBack(context.Properties, CompanySignInProblem.Failed));
                context.HandleResponse();
                return Task.CompletedTask;
            };
        });
        services.ConfigureExternalCookie(o =>
        {
            o.Cookie.Name = "ExpenseFlow.CompanyAccount";
            o.Cookie.SameSite = SameSiteMode.Lax; // the browser is on its way back from another website
            o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        });
        return services;
    }

    private static void Check(CompanySignInOptions options)
    {
        if (!Uri.TryCreate(options.Authority, UriKind.Absolute, out var address) || address.Scheme is not ("http" or "https"))
        {
            throw new InvalidOperationException("CompanySignIn:Authority must be a full web address.");
        }

        if (options.ClientId.Length == 0)
        {
            throw new InvalidOperationException("CompanySignIn:ClientId is missing.");
        }

        if (ForEverybody.Any(part => address.AbsolutePath.StartsWith(part, StringComparison.OrdinalIgnoreCase)))
        {
            throw new InvalidOperationException("CompanySignIn:Authority must belong to one company: put its tenant into the address.");
        }
    }

    /// <summary>Inside Docker "localhost" is the container itself, so requests of the server go to the other address of the same service.</summary>
    private sealed class InternalAddress(Uri known, Uri reachable) : DelegatingHandler(new HttpClientHandler())
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            if (request.RequestUri is { } asked && Uri.Compare(asked, known, UriComponents.SchemeAndServer, UriFormat.Unescaped, StringComparison.OrdinalIgnoreCase) == 0)
            {
                request.RequestUri = new Uri(reachable, asked.PathAndQuery);
                request.Headers.Host = known.Authority;
            }

            return base.SendAsync(request, cancellationToken);
        }
    }
}
