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

// Valdikliai (controllers) – klasės, kurios priima užklausas (žr. Controllers/).
// Išvardijimai (pvz., kategorija) JSON'e rodomi tekstu („Degalai“), o ne skaičiumi – skaitomiau ir stabiliau
builder.Services
    .AddControllers(o => o.Filters.Add<CookieAntiforgeryFilter>()) // CSRF: žr. CookieAntiforgeryFilter
    .AddJsonOptions(o =>
    {
        o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        o.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict;
        // Laukų vardai klaidų sąraše – su mažąja raide pradžioje („vatCode“), kaip ir visi kiti JSON laukai
        o.JsonSerializerOptions.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
        // Neteisingas JSON gauna bendrą pranešimą, be techninio System.Text.Json teksto su klasių vardais (OWASP A10: vidaus detalės neatskleidžiamos)
        o.AllowInputFormatterExceptionMessages = false;
    });

// Tie patys JSON nustatymai ir OpenAPI aprašui (jį sudaro minimalių API nustatymai): išvardijimai – tekstas, skaičiai – tik skaičiai.
// Be to OpenAPI aprašas rodytų kategoriją kaip skaičių, o id kaip „skaičius arba tekstas“, ir sugeneruoti tipai būtų klaidingi.
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
});

// Visos klaidos (taisyklės, nerasta, konfliktas) paverčiamos vienodo formato ProblemDetails atsakymu
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();

// Laikrodis: visas serverio kodas laiką ima iš TimeProvider (testuose jį galima pakeisti netikru), o ne iš DateTime.Now.
builder.Services.AddSingleton(TimeProvider.System);

// Čekių failų vieta: kelias paverčiamas pilnu (nuo projekto aplanko), kad nepriklausytų nuo to, iš kur paleista programa
builder.Services.Configure<StorageOptions>(builder.Configuration.GetSection(StorageOptions.Section));
builder.Services.PostConfigure<StorageOptions>(o =>
    o.ReceiptsPath = Path.GetFullPath(o.ReceiptsPath, builder.Environment.ContentRootPath));

// Duomenų apsaugos raktai: jais šifruojami prisijungimo slapukai ir antiforgery žetonai. Jei raktai laikomi tik atmintyje,
// perkrovus API jie sugeneruojami iš naujo ir visi atjungiami. Docker'yje aplanką (DataProtection:KeysPath) prijungiame
// kaip tomą, todėl sesijos išlieka. Kūrimo kompiuteryje nustatymo nėra – naudojamas įprastas „Windows“ saugojimas.
var dataProtectionKeysPath = builder.Configuration["DataProtection:KeysPath"];
if (!string.IsNullOrWhiteSpace(dataProtectionKeysPath))
{
    builder.Services.AddDataProtection()
        .PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath))
        .SetApplicationName("ExpenseFlow"); // vienodas pavadinimas – raktai tinka ir po atvaizdo perkūrimo
}

// JWT nustatymai programėlei. Be rakto (ar su per trumpu) programa nepasileidžia: geriau iš karto sustoti,
// nei veikti su silpnu raktu, kurį galima atspėti. Raktas – tik iš paslapčių: dotnet user-secrets set "Jwt:Key" "..."
builder.Services.AddOptions<JwtOptions>()
    .Bind(builder.Configuration.GetSection(JwtOptions.Section))
    .Validate(o => Encoding.UTF8.GetByteCount(o.Key) >= 32, "Jwt:Key nenurodytas arba trumpesnis nei 32 baitai.")
    .ValidateOnStart();

// Duomenų bazė: ryšio eilutė imama iš nustatymų. Slaptažodžio joje nėra: kūrimui naudojamas Windows prisijungimas.
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Nėra nustatymo ConnectionStrings:DefaultConnection.");
builder.Services.AddInfrastructure(connectionString);
builder.Services.AddApplication(); // verslo logikos servisai

// Prisijungimo sistema (ASP.NET Core Identity): paskyros, slaptažodžių maiša, vaidmenys, užrakinimas.
// Kriptografijos patys nerašome – Identity yra patikrinta ir pati saugo slaptažodį kaip maišą (PBKDF2 + druska).
builder.Services.AddIdentity<IdentityUser, IdentityRole>(o =>
    {
        // Slaptažodžio taisyklės (NF16): bent 8 simboliai, didžioji ir mažoji raidė, skaitmuo, specialusis simbolis
        o.Password.RequiredLength = 8;
        o.Password.RequireDigit = true;
        o.Password.RequireUppercase = true;
        o.Password.RequireLowercase = true;
        o.Password.RequireNonAlphanumeric = true;
        // Vienas el. paštas – viena paskyra
        o.User.RequireUniqueEmail = true;
        // Užrakinimas (NF17): po 5 klaidingų bandymų paskyra užrakinama 15 min. – apsauga nuo slaptažodžio spėliojimo
        o.Lockout.AllowedForNewUsers = true;
        o.Lockout.MaxFailedAccessAttempts = 5;
        o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    })
    .AddEntityFrameworkStores<AppDbContext>()           // paskyros saugomos mūsų duomenų bazėje (AspNetUsers ir kt.)
    .AddDefaultTokenProviders()
    .AddErrorDescriber<LithuanianIdentityErrorDescriber>(); // klaidos lietuviškai

// Prisijungimo slapukas. HttpOnly – JavaScript jo nemato (XSS jo nepavogs); SameSite=Strict – naršyklė jo nesiunčia
// iš svetimų svetainių (apsauga nuo CSRF). SameAsRequest: per HTTPS slapukas Secure, o Docker'yje per http irgi veikia.
builder.Services.ConfigureApplicationCookie(o =>
{
    o.Cookie.HttpOnly = true;
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.ExpireTimeSpan = TimeSpan.FromMinutes(30); // sesija baigiasi po 30 min. be veiklos (NF17)
    o.SlidingExpiration = true;                  // kiekviena veikla pratęsia sesiją
    ExpenseFlow.Api.Auth.BackgroundRefresh.Apply(o); // ...bet ne varpelio foniniai atnaujinimai (kitaip sesija nesibaigtų niekada)
    // API neperadresuoja į prisijungimo puslapį (tai darytų React): grąžina 401 – neprisijungta, 403 – draudžiama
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

// Du prisijungimo būdai viename API: svetainė – slapukas, programėlė – JWT. „Smart“ schema pasirenka pagal užklausą:
// yra antraštė „Authorization: Bearer ...“ → tikriname JWT, kitaip → slapuką. Valdikliai apie tai nieko nežino.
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

// JWT tikrinimo taisyklės: parašas (raktas), leidėjas, auditorija ir galiojimo laikas – visi privalomi.
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((o, jwt) =>
    {
        o.MapInboundClaims = false; // vaidmenų ir el. pašto laukų pavadinimų nekeisti („role“, „email“)
        // Kiekvienoje užklausoje su JWT patikriname, ar paskyra vis dar gali veikti (kaip slapuko saugos ženklo patikra svetainėje):
        // deaktyvuotas darbuotojas, užrakinta paskyra ar pasikeitę vaidmenys nutraukia sesiją iškart, o ne po 15 min.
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

// CSRF apsauga: žetoną svetainė gauna slapuke XSRF-TOKEN (iš /auth/me) ir grąžina antraštėje X-XSRF-TOKEN.
// Antras slapukas (ExpenseFlow.Antiforgery) lieka tik serveriui: tikrinama, ar abu sutampa.
builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "X-XSRF-TOKEN";
    o.Cookie.Name = "ExpenseFlow.Antiforgery";
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; // kaip ir prisijungimo slapukas (veikia ir per http Docker'yje)
    o.Cookie.SameSite = SameSiteMode.Strict;
});

// Užklausų ribojimas (rate limiting): ne daugiau kaip 10 prisijungimo ir registracijos bandymų per minutę iš vieno IP
// adreso, kitaip – 429. Apsaugo nuo slaptažodžių „spėliojimo“ robotu (A07). Riba imama iš nustatymų.
var loginPermitLimit = builder.Configuration.GetValue("RateLimiting:LoginPermitLimit", 10);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = loginPermitLimit, Window = TimeSpan.FromMinutes(1) }));
    // Žetono atnaujinimas: laisvesnis (programėlė atnaujina savaime), bet vis tiek ribojamas – 60 per minutę iš vieno IP
    o.AddPolicy("refresh", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1) }));
});

// Už atvirkštinio tarpinio serverio (Caddy / nginx Docker'yje) visos užklausos ateina iš JO adreso, todėl ribojimas pagal IP
// užblokuotų visus kartu. Kai Proxy:ForwardedHeaders = true, tikrasis naudotojo adresas imamas iš antraštės X-Forwarded-For.
// Įjungti TIK kai API pasiekiamas vien per tarpinį serverį (kitaip naudotojas galėtų pats pasirinkti „savo IP“).
if (builder.Configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
{
    builder.Services.Configure<ForwardedHeadersOptions>(o =>
    {
        o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        o.KnownIPNetworks.Clear();
        o.KnownProxies.Clear();
    });
}

// Prieiga draudžiama pagal nutylėjimą (OWASP A01): kiekvienas adresas reikalauja prisijungimo, nebent jis aiškiai
// pažymėtas [AllowAnonymous]. Naujas valdiklis be atributo bus uždarytas, o ne netyčia atviras.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

builder.Services.Configure<RegistrationOptions>(builder.Configuration.GetSection(RegistrationOptions.Section));

// Deaktyvavus darbuotoją ar pakeitus vaidmenis (SecurityStamp pasikeičia) naršyklės sesija nutrūksta per ~1 min.:
// tiek dažnai serveris iš naujo patikrina, ar slapuke įrašytas „spynos ženklas“ dar galioja (R16, R20).
builder.Services.Configure<SecurityStampValidatorOptions>(o => o.ValidationInterval = TimeSpan.FromMinutes(1));

// Prisijungusio naudotojo prieiga servisams: HttpContext – kas kreipiasi; SignInGuard – slaptažodžio patikra
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddScoped<SignInGuard>();
// Paskyrų „tiltas“: viena klasė įgyvendina dvi mažas Application sąsajas (sesijų nutraukimas, paskyrų duomenys)
builder.Services.AddScoped<IdentityGateway>();
builder.Services.AddScoped<IAccountSessions>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<IUserDirectory>(p => p.GetRequiredService<IdentityGateway>());
builder.Services.AddScoped<AdminUserService>();

// Sveikatos patikra: /api/v1/health tikrina ir ryšį su duomenų baze
builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

// OpenAPI – .NET pats sudaro API aprašą iš valdiklių (JSON), kurį rodo Swagger UI ir Scalar.
// Veiksmų paaiškinimai ateina iš /// komentarų (žr. GenerateDocumentationFile .csproj), o dokumento „viršelį“ ir
// klaidų atsakymus (401, 403, 404, 429...) prideda mūsų du transformeriai (Common/OpenApiSetup.cs).
builder.Services.AddOpenApi(o =>
{
    o.AddDocumentTransformer<ApiInfoTransformer>();
    o.AddDocumentTransformer<BearerSecuritySchemeTransformer>();
    o.AddOperationTransformer<ErrorResponsesTransformer>();
});

var app = builder.Build();

// Tikrasis naudotojo adresas už tarpinio serverio (žr. Proxy:ForwardedHeaders): turi būti pačioje pradžioje, nes jį naudoja ribojimas
if (app.Configuration.GetValue<bool>("Proxy:ForwardedHeaders"))
{
    app.UseForwardedHeaders();
}

// Saugos antraštės visiems API atsakymams. OnStarting – kviečiama prieš pat siunčiant antraštes: UseExceptionHandler
// klaidos atveju išvalo atsakymą kartu su jo antraštėmis, o šis kvietimas vis tiek suveikia, todėl antraštės yra ir
// klaidų (500, 404) atsakymuose. (Svetainės puslapių CSP nustatys nginx, kai bus Docker.)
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

// Pagauna neapdorotas klaidas ir perduoda ApiExceptionHandler (turi būti pačioje pradžioje)
app.UseExceptionHandler();
// Tuščius klaidų atsakymus (pvz., 404 neegzistuojančiam adresui) taip pat pateikia kaip ProblemDetails
app.UseStatusCodePages();

// API aprašą ir jo „meniu“ rodome tik kai nustatymuose OpenApi:Enabled = true (kūrimo aplinkoje).
// Kodėl: viešame serveryje nereikia atskleisti visų adresų.
if (app.Configuration.GetValue<bool>("OpenApi:Enabled"))
{
    app.MapOpenApi().AllowAnonymous();                // /openapi/v1.json – aprašas (tik kūrimo aplinkoje)
    app.UseSwaggerUI(o => o.SwaggerEndpoint("/openapi/v1.json", "ExpenseFlow API v1")); // /swagger
    app.MapScalarApiReference().AllowAnonymous();     // /scalar
}

// HSTS: ne kūrimo aplinkoje naršyklė ilgam įsimena, kad svetainė pasiekiama tik per HTTPS (A02)
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

// Visi http:// adresai peradresuojami į https:// (šifruotas ryšys).
app.UseHttpsRedirection();

// Svarbi tvarka: pirma atpažįstame, KAS kreipiasi (slapukas), tada tikriname, KĄ jam leidžiama (autorizacija)
// Maršrutas turi būti žinomas prieš ribojimą (ribojimas taikomas pagal adreso atributą)
app.UseRouting();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

// Prijungia valdiklių adresus ([Route]) prie programos.
app.MapControllers();

// Paruoštas .NET sveikatos patikros adresas (atsako Healthy arba Unhealthy); anksčiau čia buvo paprastas valdiklis
app.MapHealthChecks("/api/v1/health").AllowAnonymous(); // sveikatą turi galėti tikrinti ir Docker be prisijungimo

// Pradžios puslapis (/): paaiškina, kas tai per adresas, ir nuveda į dokumentaciją – vietoj sauso „401“
app.MapApiHomePage();

// Migracijos paleidžiant: tik kai nustatyta Database:MigrateOnStartup = true (kūrimo aplinkoje).
// Kodėl ne visada: viešame serveryje duomenų bazės keitimą turi paleisti žmogus sąmoningai.
if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    // Seed:Enabled – ar įkelti testinius duomenis (tik tuščioje duomenų bazėje)
    await app.Services.InitializeDatabaseAsync(
        app.Configuration.GetValue<bool>("Seed:Enabled"), app.Configuration["Seed:DemoPassword"]);
}

app.Run();

// Reikalinga integraciniams testams (WebApplicationFactory<Program>): su aukščiausio lygio sakiniais klasė Program
// kitaip būtų paslėpta kitiems projektams. Tuščia dalis (partial) jos neįtakoja.
public partial class Program;
