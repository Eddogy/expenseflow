using System.Text.Encodings.Web;
using System.Text.Unicode;
using ExpenseFlow.TestBank.Api;
using ExpenseFlow.TestBank.Payments;
using ExpenseFlow.TestBank.Scenarios;
using Microsoft.Extensions.WebEncoders;

namespace ExpenseFlow.TestBank;

/// <summary>
/// The test bank: takes payments from ExpenseFlow, shows a person the page where they are confirmed and answers with
/// the codes real banks use. No money moves. A class with a name, because the tests also know the Program of the API.
/// </summary>
public sealed class BankProgram
{
    private BankProgram()
    {
    }

    public static void Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        AddBank(builder);

        var app = builder.Build();
        UseBank(app);
        app.Run();
    }

    /// <summary>What the bank is made of. Apart from Main, because the demonstration starts the bank inside a browser.</summary>
    public static void AddBank(WebApplicationBuilder builder)
    {
        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddSingleton<PaymentBook>();

        // Every scenario is a class. A new one is written, added here, and appears on the page of the bank by itself.
        builder.Services.AddSingleton<IScenario, PaidScenario>();
        builder.Services.AddSingleton<IScenario, WrongAccountScenario>();
        builder.Services.AddSingleton<IScenario, NoMoneyScenario>();
        builder.Services.AddSingleton<IScenario, SlowScenario>();
        builder.Services.AddSingleton<IScenario, SilentScenario>();

        builder.Services.AddOptions<BankOptions>()
            .Bind(builder.Configuration.GetSection(BankOptions.Section))
            .Validate(o => o.ApiKey.Length >= 16 || builder.Environment.IsDevelopment(), "Bank:ApiKey is missing or shorter than 16 characters.")
            .Validate(o => Uri.TryCreate(o.PublicUrl, UriKind.Absolute, out _), "Bank:PublicUrl must be a full address.")
            .ValidateOnStart();

        builder.Services.AddRazorPages();
        builder.Services.AddAntiforgery(o => o.Cookie.Name = "TestBank.Antiforgery");
        // Lithuanian letters stay readable in the source of the page instead of turning into codes
        builder.Services.Configure<WebEncoderOptions>(o => o.TextEncoderSettings = new TextEncoderSettings(UnicodeRanges.All));
    }

    public static void UseBank(WebApplication app)
    {
        app.UseMiddleware<SecurityHeaders>();
        app.UseStatusCodePagesWithReExecute("/not-found");
        app.UseStaticFiles();
        app.UseRouting();
        app.UseAntiforgery();
        app.MapRazorPages();
        app.MapPaymentApi();
        app.MapGet("/health", () => "ok");
    }
}
