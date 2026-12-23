using ExpenseFlow.Api.Auth;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseFlow.Application;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// Išvardijimai JSON'e – tekstu („Degalai“), ne skaičiumi
builder.Services
    .AddControllers(o => o.Filters.Add<CookieAntiforgeryFilter>()) // CSRF: žr. CookieAntiforgeryFilter
    .AddJsonOptions(o =>
    {
        o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        o.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict;
        // Laukų vardai klaidose – camelCase („vatCode“), kaip visame JSON
        o.JsonSerializerOptions.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
        // Neteisingas JSON – bendras pranešimas be vidinių detalių (A10)
        o.AllowInputFormatterExceptionMessages = false;
    });

// Tie patys JSON nustatymai OpenAPI aprašui, kad sugeneruoti tipai būtų teisingi
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
});

// Visos klaidos – vienodo formato ProblemDetails
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();

// Laiką visur imame iš TimeProvider, kad testuose jį būtų galima pakeisti
builder.Services.AddSingleton(TimeProvider.System);

// Pilnas kelias, kad nepriklausytų nuo paleidimo aplanko
builder.Services.Configure<StorageOptions>(builder.Configuration.GetSection(StorageOptions.Section));
builder.Services.PostConfigure<StorageOptions>(o =>
    o.ReceiptsPath = Path.GetFullPath(o.ReceiptsPath, builder.Environment.ContentRootPath));

// Duomenų apsaugos raktai saugomi diske – kitaip po perkrovimo visi naudotojai atjungiami
var dataProtectionKeysPath = builder.Configuration["DataProtection:KeysPath"];
if (!string.IsNullOrWhiteSpace(dataProtectionKeysPath))
{
    builder.Services.AddDataProtection()
        .PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath))
        .SetApplicationName("ExpenseFlow"); // vienodas pavadinimas – raktai tinka ir po atvaizdo perkūrimo
}

// Be pakankamai ilgo JWT rakto programa nepasileidžia (raktas – tik iš paslapčių)
builder.Services.AddOptions<JwtOptions>()
    .Bind(builder.Configuration.GetSection(JwtOptions.Section))
    .Validate(o => Encoding.UTF8.GetByteCount(o.Key) >= 32, "Jwt:Key nenurodytas arba trumpesnis nei 32 baitai.")
    .ValidateOnStart();

// Kūrime – Windows prisijungimas, slaptažodžio ryšio eilutėje nėra
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Nėra nustatymo ConnectionStrings:DefaultConnection.");
builder.Services.AddInfrastructure(connectionString);
if (builder.Configuration.GetValue<bool>("Seed:Enabled") && builder.Configuration.GetValue("Seed:Documents", true))
{
    builder.Services.AddSampleDocuments(); // receipt photos and invoices for the demo expenses
}

builder.Services.AddApplication(); // verslo logikos servisai

// Identity: paskyros, slaptažodžių maišos (PBKDF2), vaidmenys, užrakinimas
builder.Services.AddIdentity<IdentityUser, IdentityRole>(o =>
    {
        // Bent 8 simboliai, didžioji ir mažoji raidė, skaitmuo, simbolis (NF16)
        o.Password.RequiredLength = 8;
        o.Password.RequireDigit = true;
        o.Password.RequireUppercase = true;
        o.Password.RequireLowercase = true;
        o.Password.RequireNonAlphanumeric = true;
        o.User.RequireUniqueEmail = true;
        // Po 5 klaidų – užrakinama 15 min. (NF17)
        o.Lockout.AllowedForNewUsers = true;
        o.Lockout.MaxFailedAccessAttempts = 5;
        o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    })
    .AddEntityFrameworkStores<AppDbContext>()           // paskyros saugomos mūsų duomenų bazėje (AspNetUsers ir kt.)
    .AddDefaultTokenProviders()
    .AddErrorDescriber<LithuanianIdentityErrorDescriber>(); // klaidos lietuviškai

// HttpOnly – nepasiekiamas JavaScript; SameSite=Strict – nesiunčiamas iš svetimų svetainių (CSRF)
builder.Services.ConfigureApplicationCookie(o =>
{
    o.Cookie.HttpOnly = true;
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.ExpireTimeSpan = TimeSpan.FromMinutes(30); // sesija baigiasi po 30 min. be veiklos (NF17)
    o.SlidingExpiration = true;                  // kiekviena veikla pratęsia sesiją
    ExpenseFlow.Api.Auth.BackgroundRefresh.Apply(o); // ...bet ne varpelio foniniai atnaujinimai (kitaip sesija nesibaigtų niekada)
    // API neperadresuoja į prisijungimo puslapį: 401 arba 403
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

// Svetainė – slapukas, programėlė – JWT: schema parenkama pagal Authorization antraštę
builder.Services
    .AddAuthentication(o =>
    {
        o.DefaultAuthenticateScheme = "Smart";
        o.DefaultChallengeScheme = "Smart";
        o.DefaultForbidScheme = "Smart";
    })
    .AddPolicyScheme("Smart", "Slapukas arba JWT", o => o.ForwardDefaultSelector = ctx =>
        ctx.Request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.Ordinal)
            ? JwtBearerDefaults.AuthenticationScheme
            : IdentityConstants.ApplicationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((o, jwt) =>
    {
        o.MapInboundClaims = false; // vaidmenų ir el. pašto laukų pavadinimų nekeisti („role“, „email“)
        // Deaktyvuotas darbuotojas ar pakeisti vaidmenys nutraukia JWT sesiją iškart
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
                    ctx.Fail("Žetonas nebegalioja.");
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
            ClockSkew = TimeSpan.FromMinutes(1), // leidžiamas 1 min. laikrodžių neatitikimas tarp serverio ir telefono
            NameClaimType = "email",
            RoleClaimType = "role",
        };
    });
builder.Services.AddScoped<TokenService>();

// CSRF: žetonas slapuke XSRF-TOKEN, grąžinamas antraštėje X-XSRF-TOKEN
builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "X-XSRF-TOKEN";
    o.Cookie.Name = "ExpenseFlow.Antiforgery";
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; // kaip ir prisijungimo slapukas (veikia ir per http Docker'yje)
    o.Cookie.SameSite = SameSiteMode.Strict;
});

// Ne daugiau kaip 10 prisijungimo bandymų per minutę iš vieno IP (A07)
var loginPermitLimit = builder.Configuration.GetValue("RateLimiting:LoginPermitLimit", 10);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = loginPermitLimit, Window = TimeSpan.FromMinutes(1) }));
    // Žetono atnaujinimui – laisvesnė riba
    o.AddPolicy("refresh", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1) }));
});

// Už tarpinio serverio tikrasis IP imamas iš X-Forwarded-For.
// Įjungti tik kai API pasiekiamas vien per tarpinį serverį – kitaip IP galima suklastoti.
if (builder.Configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
{
    builder.Services.Configure<ForwardedHeadersOptions>(o =>
    {
        o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        o.KnownIPNetworks.Clear();
        o.KnownProxies.Clear();
    });
}

// Prieiga draudžiama pagal nutylėjimą: atviri tik [AllowAnonymous] adresai (A01)
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

builder.Services.Configure<RegistrationOptions>(builder.Configuration.GetSection(RegistrationOptions.Section));

// Pakeitus vaidmenis ar deaktyvavus paskyrą, sesija nutrūksta per ~1 min. (R16, R20)
builder.Services.Configure<SecurityStampValidatorOptions>(o => o.ValidationInterval = TimeSpan.FromMinutes(1));

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddScoped<SignInGuard>();
builder.Services.AddScoped<IdentityGateway>();
builder.Services.AddScoped<IAccountSessions>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<IUserDirectory>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<AdminUserService>();
builder.Services.AddScoped<PasswordService>();

// /api/v1/health tikrina ir duomenų bazę
builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

// OpenAPI aprašas (Swagger UI, Scalar); aprašymai – iš /// komentarų
builder.Services.AddOpenApi(o =>
{
    o.AddDocumentTransformer<ApiInfoTransformer>();
    o.AddDocumentTransformer<BearerSecuritySchemeTransformer>();
    o.AddOperationTransformer<ErrorResponsesTransformer>();
});

var app = builder.Build();

// Turi būti pirmas – jį naudoja užklausų ribojimas
if (app.Configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
{
    app.UseForwardedHeaders();
}

// Saugos antraštės ir klaidų atsakymams: OnStarting suveikia net po UseExceptionHandler
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        var headers = context.Response.Headers;
        headers.XContentTypeOptions = "nosniff";                       // naršyklė neturi „atspėti“ failo tipo (apsauga nuo paslėpto scenarijaus)
        headers.XFrameOptions = "DENY";                                // puslapio negalima įdėti į svetimą rėmą (clickjacking)
        headers["Referrer-Policy"] = "strict-origin-when-cross-origin"; // į kitas svetaines nesiunčiamas pilnas adresas
        return Task.CompletedTask;
    });
    await next(context);
});

app.UseExceptionHandler();
app.UseStatusCodePages();

// API aprašas tik kai OpenApi:Enabled – viešame serveryje adresų neatskleidžiame
if (app.Configuration.GetValue<bool>("OpenApi:Enabled"))
{
    app.MapOpenApi().AllowAnonymous();                // /openapi/v1.json – aprašas (tik kūrimo aplinkoje)
    app.UseSwaggerUI(o => o.SwaggerEndpoint("/openapi/v1.json", "ExpenseFlow API v1")); // /swagger
    app.MapScalarApiReference().AllowAnonymous();     // /scalar
}

// HSTS ne kūrimo aplinkoje (A02)
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.UseHttpsRedirection();

// Pirma autentifikacija, tada autorizacija; maršrutas – prieš ribojimą
app.UseRouting();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapHealthChecks("/api/v1/health").AllowAnonymous(); // sveikatą turi galėti tikrinti ir Docker be prisijungimo

// Pradžios puslapis vietoj tuščio 401
app.MapApiHomePage();

// Migracijos tik kai Database:MigrateOnStartup – serveryje DB keičiama sąmoningai
if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await app.Services.InitializeDatabaseAsync(
        app.Configuration.GetValue<bool>("Seed:Enabled"), app.Configuration["Seed:DemoPassword"]);
}

app.Run();

// Reikalinga WebApplicationFactory<Program> integraciniuose testuose
public partial class Program;
