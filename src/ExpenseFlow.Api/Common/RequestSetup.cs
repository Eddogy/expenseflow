using System.Globalization;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using ExpenseFlow.Application.Common;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Localization;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Common;

/// <summary>What happens to every request, whoever sends it: JSON, languages, errors, limits.</summary>
public static class RequestSetup
{
    public static IServiceCollection AddRequests(this IServiceCollection services, IConfiguration configuration)
    {
        // Enums are text in JSON ("Fuel"), not numbers
        services
            .AddControllers(o => o.Filters.Add<CookieAntiforgeryFilter>()) // CSRF: see CookieAntiforgeryFilter
            .AddJsonOptions(o =>
            {
                o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
                o.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict;
                // Field names in errors are camelCase ("vatCode"), as in all JSON
                o.JsonSerializerOptions.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
                // Broken JSON gets a general message without internal details
                o.AllowInputFormatterExceptionMessages = false;
            })
            // Messages of [Required], [Range] and others are looked up in the same file as all other texts
            .AddDataAnnotationsLocalization(o => o.DataAnnotationLocalizerProvider = (_, factory) => factory.Create(typeof(Texts)));

        // The language comes from Accept-Language: the website and the app send the one the person has chosen.
        // Only the texts follow it. Numbers in requests are always read the same way, otherwise "12.40" would break in Lithuanian.
        services.Configure<RequestLocalizationOptions>(o =>
        {
            o.DefaultRequestCulture = new RequestCulture(CultureInfo.InvariantCulture, CultureInfo.GetCultureInfo("en"));
            o.SupportedCultures = [CultureInfo.InvariantCulture];
            o.SupportedUICultures = [CultureInfo.GetCultureInfo("en"), CultureInfo.GetCultureInfo("lt")];
            o.RequestCultureProviders = [new AcceptLanguageHeaderRequestCultureProvider()];
        });

        // All errors have the same ProblemDetails format
        services.AddProblemDetails();
        services.AddExceptionHandler<ApiExceptionHandler>();

        // At most 10 attempts to sign in per minute from one IP
        var loginPermitLimit = configuration.GetValue("RateLimiting:LoginPermitLimit", 10);
        services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
                ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = loginPermitLimit, Window = TimeSpan.FromMinutes(1) }));
            // A looser limit for refreshing a token
            o.AddPolicy("refresh", ctx => RateLimitPartition.GetFixedWindowLimiter(
                ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1) }));
            // The VAT register belongs to somebody else and would block a server that asks too often. Counted per person
            o.AddPolicy("registry", ctx => RateLimitPartition.GetFixedWindowLimiter(
                ctx.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
            // Live updates keep a connection open, so nobody may hold more than a few of them at once
            o.AddPolicy("live", ctx => RateLimitPartition.GetConcurrencyLimiter(
                ctx.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "unknown",
                _ => new ConcurrencyLimiterOptions { PermitLimit = 8 }));
        });

        // Behind a proxy the real IP comes from X-Forwarded-For.
        // Switch on only when the API can be reached through the proxy alone, otherwise the IP can be forged.
        if (configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
        {
            services.Configure<ForwardedHeadersOptions>(o =>
            {
                o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                o.KnownIPNetworks.Clear();
                o.KnownProxies.Clear();
            });
        }

        return services;
    }
}
