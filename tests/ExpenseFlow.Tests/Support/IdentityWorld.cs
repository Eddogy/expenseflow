using ExpenseFlow.Api.Auth;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace ExpenseFlow.Tests.Support;

/// <summary>Tikras ASP.NET Core Identity su TestWorld DB; paskyros Id sutampa su FakeCurrentUser.UserId.</summary>
public sealed class IdentityWorld : IDisposable
{
    public const string Password = "Testas123!";

    private readonly ServiceProvider _provider;

    public IdentityWorld(TestWorld world)
    {
        World = world;
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton(world.Db); // ta pati DB kaip servisų testuose
        services.AddHttpContextAccessor();
        services.AddIdentity<IdentityUser, IdentityRole>(o =>
            {
                o.Password.RequiredLength = 8;
                o.Lockout.AllowedForNewUsers = true;
                o.Lockout.MaxFailedAccessAttempts = 5;
                o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
            })
            .AddEntityFrameworkStores<AppDbContext>()
            .AddDefaultTokenProviders();
        services.AddSingleton<TimeProvider>(world.Time);
        services.AddScoped<ExpenseFlow.Application.Interfaces.IAppDbContext>(_ => world.Db);
        _provider = services.BuildServiceProvider();
        // Vaidmenys sukuriami kaip paleidžiant programą, kitaip UserManager negalėtų jų priskirti
        ExpenseFlow.Infrastructure.DatabaseInitializer.EnsureRolesAsync(_provider.GetRequiredService<RoleManager<IdentityRole>>()).GetAwaiter().GetResult();
        // SignInManager reikia HttpContext (slapukų schemai); DefaultHttpContext pakanka slaptažodžio patikrai
        _provider.GetRequiredService<IHttpContextAccessor>().HttpContext = new DefaultHttpContext { RequestServices = _provider };
    }

    public TestWorld World { get; }
    public UserManager<IdentityUser> Users => _provider.GetRequiredService<UserManager<IdentityUser>>();

    public SignInGuard Guard() => new(Users, _provider.GetRequiredService<SignInManager<IdentityUser>>(), World.Db, NullLogger<SignInGuard>.Instance);

    public PasswordService Passwords() => new(Users, _provider.GetRequiredService<SignInManager<IdentityUser>>(), World.Sessions, World.User, World.Audit, World.Db);

    public AdminUserService Admin() => new(Users, World.Db, World.User, World.Audit, World.Time);

    /// <summary>Sukuria paskyrą darbuotojui (el. paštas = darbuotojo) su nurodytais vaidmenimis ir susieja su juo.</summary>
    public async Task<IdentityUser> AddAccountAsync(Employee employee, params string[] roles)
    {
        // Testų darbuotojų el. paštuose gali būti lietuviškų raidžių, kurių Identity naudotojo varde neleidžia
        var email = employee.Email.All(char.IsAscii) ? employee.Email : $"darbuotojas{employee.Id}@logitera.lt";
        var user = new IdentityUser { Id = $"user-{employee.Id}", UserName = email, Email = email };
        var created = await Users.CreateAsync(user, Password);
        Assert.True(created.Succeeded, string.Join("; ", created.Errors.Select(e => e.Description)));
        foreach (var role in roles)
        {
            await Users.AddToRoleAsync(user, role);
        }

        employee.IdentityUserId = user.Id;
        await World.Db.SaveChangesAsync();
        return user;
    }

    public void Dispose() => _provider.Dispose();
}
