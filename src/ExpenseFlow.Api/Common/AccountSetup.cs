using System.Text;
using ExpenseFlow.Api.Auth;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace ExpenseFlow.Api.Common;

/// <summary>Who the person is and what they may do: accounts, the cookie of the website, the token of the app, CSRF.</summary>
public static class AccountSetup
{
    public static IServiceCollection AddAccounts(this IServiceCollection services, IConfiguration configuration)
    {
        // Data protection keys are kept on disk, otherwise every restart would sign everyone out
        var dataProtectionKeysPath = configuration["DataProtection:KeysPath"];
        if (!string.IsNullOrWhiteSpace(dataProtectionKeysPath))
        {
            services.AddDataProtection()
                .PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath))
                .SetApplicationName("ExpenseFlow"); // a fixed name, so that the keys still work after the image is built again
        }

        // Without a long enough JWT key the program does not start (the key comes only from secrets)
        services.AddOptions<JwtOptions>()
            .Bind(configuration.GetSection(JwtOptions.Section))
            .Validate(o => Encoding.UTF8.GetByteCount(o.Key) >= 32, "Jwt:Key is missing or shorter than 32 bytes.")
            .ValidateOnStart();

        // Identity: accounts, password hashes (PBKDF2), roles, lockout
        services.AddIdentity<IdentityUser, IdentityRole>(o =>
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
        services.ConfigureApplicationCookie(o =>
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
        services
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

        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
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
        services.AddScoped<TokenService>();

        // CSRF: the token is in the cookie XSRF-TOKEN and comes back in the header X-XSRF-TOKEN
        services.AddAntiforgery(o =>
        {
            o.HeaderName = "X-XSRF-TOKEN";
            o.Cookie.Name = "ExpenseFlow.Antiforgery";
            o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; // like the sign-in cookie (works over http in Docker too)
            o.Cookie.SameSite = SameSiteMode.Strict;
        });

        // Access is denied by default: only addresses with [AllowAnonymous] are open
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());


        // After a change of roles or a deactivated account the session ends within about 1 minute
        services.Configure<SecurityStampValidatorOptions>(o => o.ValidationInterval = TimeSpan.FromMinutes(1));

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddScoped<SignInGuard>();
        services.AddScoped<IdentityGateway>();
        services.AddScoped<IAccountSessions>(p => p.GetRequiredService<IdentityGateway>());
        services.AddScoped<IUserDirectory>(p => p.GetRequiredService<IdentityGateway>());
        services.AddScoped<IInvitedAccounts>(p => p.GetRequiredService<IdentityGateway>());
        services.AddScoped<AdminUserService>();
        services.AddScoped<InvitationService>();
        services.AddSingleton<SetupCode>();
        services.AddScoped<SetupService>();
        services.AddScoped<PasswordService>();

        return services;
    }
}
