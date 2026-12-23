using ExpenseFlow.Api.Auth;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseFlow.Application;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Localization;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using System.Globalization;
using System.Text;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// Enums are text in JSON ("Fuel"), not numbers
builder.Services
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
builder.Services.Configure<RequestLocalizationOptions>(o =>
{
    o.DefaultRequestCulture = new RequestCulture(CultureInfo.InvariantCulture, CultureInfo.GetCultureInfo("en"));
    o.SupportedCultures = [CultureInfo.InvariantCulture];
    o.SupportedUICultures = [CultureInfo.GetCultureInfo("en"), CultureInfo.GetCultureInfo("lt")];
    o.RequestCultureProviders = [new AcceptLanguageHeaderRequestCultureProvider()];
});

// The same JSON settings for the OpenAPI description, so that the generated types are right
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
});

// All errors have the same ProblemDetails format
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();

// Time always comes from TimeProvider, so that tests can change it
builder.Services.AddSingleton(TimeProvider.System);

// The full path, so that it does not depend on the folder the program starts from
builder.Services.Configure<StorageOptions>(builder.Configuration.GetSection(StorageOptions.Section));
builder.Services.PostConfigure<StorageOptions>(o =>
    o.ReceiptsPath = Path.GetFullPath(o.ReceiptsPath, builder.Environment.ContentRootPath));

// Data protection keys are kept on disk, otherwise every restart would sign everyone out
var dataProtectionKeysPath = builder.Configuration["DataProtection:KeysPath"];
if (!string.IsNullOrWhiteSpace(dataProtectionKeysPath))
{
    builder.Services.AddDataProtection()
        .PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath))
        .SetApplicationName("ExpenseFlow"); // a fixed name, so that the keys still work after the image is built again
}

// Without a long enough JWT key the program does not start (the key comes only from secrets)
builder.Services.AddOptions<JwtOptions>()
    .Bind(builder.Configuration.GetSection(JwtOptions.Section))
    .Validate(o => Encoding.UTF8.GetByteCount(o.Key) >= 32, "Jwt:Key is missing or shorter than 32 bytes.")
    .ValidateOnStart();

// Development uses the Windows account, so the connection string has no password
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("The setting ConnectionStrings:DefaultConnection is missing.");
builder.Services.AddInfrastructure(connectionString);
builder.Services.AddBank(builder.Configuration); // the test bank, or none: then the company pays with a file
builder.Services.AddVatRegistry(builder.Configuration); // VAT numbers of vendors
if (builder.Configuration.GetValue<bool>("Seed:Enabled") && builder.Configuration.GetValue("Seed:Documents", true))
{
    builder.Services.AddSampleDocuments(); // receipt photos and invoices for the demo expenses
}

builder.Services.AddApplication(); // services with the business logic

// Identity: accounts, password hashes (PBKDF2), roles, lockout
builder.Services.AddIdentity<IdentityUser, IdentityRole>(o =>
    {
        // At least 8 characters, a capital and a small letter, a digit and a symbol
        o.Password.RequiredLength = 8;
        o.Password.RequireDigit = true;
        o.Password.RequireUppercase = true;
        o.Password.RequireLowercase = true;
        o.Password.RequireNonAlphanumeric = true;
        o.User.RequireUniqueEmail = true;
        // Locked for 15 minutes after 5 failures
        o.Lockout.AllowedForNewUsers = true;
        o.Lockout.MaxFailedAccessAttempts = 5;
        o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    })
    .AddEntityFrameworkStores<AppDbContext>()           // accounts are kept in our own database (AspNetUsers and others)
    .AddDefaultTokenProviders()
    .AddTokenProvider<InvitationTokenProvider>(InvitationTokenProvider.ProviderName)
    .AddErrorDescriber<LocalizedIdentityErrorDescriber>();

// HttpOnly: JavaScript cannot reach it; SameSite=Strict: it is not sent from other websites (CSRF)
builder.Services.ConfigureApplicationCookie(o =>
{
    o.Cookie.Name = "ExpenseFlow.SignIn"; // every cookie name is explained in the privacy notice
    o.Cookie.HttpOnly = true;
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.ExpireTimeSpan = TimeSpan.FromMinutes(30); // the session ends after 30 minutes without activity
    o.SlidingExpiration = true;                  // every activity extends the session
    ExpenseFlow.Api.Auth.BackgroundRefresh.Apply(o); // ...but not the background refresh of the bell (otherwise the session would never end)
    // The API does not redirect to a sign-in page: it answers 401 or 403
    o.Events.OnRedirectToLogin = ctx =>
    {
        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    o.Events.OnRedirectToAccessDenied = ctx =>
    {
        ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

// A cookie for the website, a JWT for the app: the Authorization header decides which one
builder.Services
    .AddAuthentication(o =>
    {
        o.DefaultAuthenticateScheme = "Smart";
        o.DefaultChallengeScheme = "Smart";
        o.DefaultForbidScheme = "Smart";
    })
    .AddPolicyScheme("Smart", "Cookie or JWT", o => o.ForwardDefaultSelector = ctx =>
        ctx.Request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.Ordinal)
            ? JwtBearerDefaults.AuthenticationScheme
            : IdentityConstants.ApplicationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((o, jwt) =>
    {
        o.MapInboundClaims = false; // do not rename the role and email fields ("role", "email")
        // An inactive employee or changed roles end the JWT session at once
        o.Events = new JwtBearerEvents
        {
            OnTokenValidated = async ctx =>
            {
                var users = ctx.HttpContext.RequestServices.GetRequiredService<UserManager<IdentityUser>>();
                var guard = ctx.HttpContext.RequestServices.GetRequiredService<SignInGuard>();
                var user = await users.FindByIdAsync(ctx.Principal?.FindFirst("sub")?.Value ?? string.Empty);
                var stamp = ctx.Principal?.FindFirst("stamp")?.Value;
                if (user is null || stamp != await users.GetSecurityStampAsync(user) || !await guard.IsAllowedAsync(user))
                {
                    ctx.Fail("The token is no longer valid.");
                }
            },
        };
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Value.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Value.Audience,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Value.Key)),
            ClockSkew = TimeSpan.FromMinutes(1), // allow a difference of 1 minute between the clocks of the server and the phone
            NameClaimType = "email",
            RoleClaimType = "role",
        };
    });
builder.Services.AddScoped<TokenService>();

// CSRF: the token is in the cookie XSRF-TOKEN and comes back in the header X-XSRF-TOKEN
builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "X-XSRF-TOKEN";
    o.Cookie.Name = "ExpenseFlow.Antiforgery";
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; // like the sign-in cookie (works over http in Docker too)
    o.Cookie.SameSite = SameSiteMode.Strict;
});

// At most 10 attempts to sign in per minute from one IP
var loginPermitLimit = builder.Configuration.GetValue("RateLimiting:LoginPermitLimit", 10);
builder.Services.AddRateLimiter(o =>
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
});

// Behind a proxy the real IP comes from X-Forwarded-For.
// Switch on only when the API can be reached through the proxy alone, otherwise the IP can be forged.
if (builder.Configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
{
    builder.Services.Configure<ForwardedHeadersOptions>(o =>
    {
        o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        o.KnownIPNetworks.Clear();
        o.KnownProxies.Clear();
    });
}

// Access is denied by default: only addresses with [AllowAnonymous] are open
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());


// After a change of roles or a deactivated account the session ends within about 1 minute
builder.Services.Configure<SecurityStampValidatorOptions>(o => o.ValidationInterval = TimeSpan.FromMinutes(1));

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddScoped<SignInGuard>();
builder.Services.AddScoped<IdentityGateway>();
builder.Services.AddScoped<IAccountSessions>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<IUserDirectory>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<IInvitedAccounts>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<AdminUserService>();
builder.Services.AddScoped<InvitationService>();
builder.Services.AddSingleton<SetupCode>();
builder.Services.AddScoped<SetupService>();
builder.Services.AddScoped<PasswordService>();

// /api/v1/health checks the database too
builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

// The OpenAPI description (Swagger UI, Scalar); its texts come from the /// comments
builder.Services.AddOpenApi(o =>
{
    o.AddDocumentTransformer<ApiInfoTransformer>();
    o.AddDocumentTransformer<BearerSecuritySchemeTransformer>();
    o.AddOperationTransformer<ErrorResponsesTransformer>();
});

var app = builder.Build();

// Must be first, because the rate limiter uses it
if (app.Configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
{
    app.UseForwardedHeaders();
}

// Security headers for error answers too: OnStarting runs even after UseExceptionHandler
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        var headers = context.Response.Headers;
        headers.XContentTypeOptions = "nosniff";                       // the browser must not guess the type of a file (protection from a hidden script)
        headers.XFrameOptions = "DENY";                                // the page cannot be put into somebody else's frame (clickjacking)
        headers["Referrer-Policy"] = "strict-origin-when-cross-origin"; // other websites do not get the full address
        return Task.CompletedTask;
    });
    await next(context);
});

app.UseRequestLocalization(); // before the error handler, so that errors are translated too
app.UseExceptionHandler();
app.UseStatusCodePages(ApiErrorPage.WriteAsync); // a page for a person, ProblemDetails for a program

// The API description only with OpenApi:Enabled: a public server does not give away its addresses
if (app.Configuration.GetValue<bool>("OpenApi:Enabled"))
{
    app.MapOpenApi().AllowAnonymous();                // /openapi/v1.json: the description (development only)
    app.UseSwaggerUI(o => o.SwaggerEndpoint("/openapi/v1.json", "ExpenseFlow API v1")); // /swagger
    app.MapScalarApiReference().AllowAnonymous();     // /scalar
}

// HSTS outside development
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.UseHttpsRedirection();

// First authentication, then authorization; routing goes before rate limiting
app.UseRouting();
app.UseAuthentication();
app.UseRateLimiter(); // after signing in: some limits are counted per person
app.UseAuthorization();

app.MapControllers();

app.MapHealthChecks("/api/v1/health").AllowAnonymous(); // Docker must be able to check the health without signing in

// The home page instead of a bare 401
app.MapApiHomePage();

// Migrations only with Database:MigrateOnStartup: on a server the database is changed deliberately
if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await app.Services.InitializeDatabaseAsync(
        app.Configuration.GetValue<bool>("Seed:Enabled"), app.Configuration["Seed:DemoPassword"]);
}

app.Run();

// Needed by WebApplicationFactory<Program> in the integration tests
public partial class Program;
