using ExpenseFlow.Application;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Common;

/// <summary>
/// The whole server without the things around it: which database it has is decided by whoever starts it.
/// Program.cs starts it with SQL Server; the demonstration starts the same server inside a browser.
/// </summary>
public static class ServerSetup
{
    public static WebApplicationBuilder AddExpenseFlow(this WebApplicationBuilder builder, Action<DbContextOptionsBuilder> database)
    {
        var services = builder.Services;
        var configuration = builder.Configuration;

        // Time always comes from TimeProvider, so that tests can change it
        services.AddSingleton(TimeProvider.System);

        // The full path, so that it does not depend on the folder the program starts from
        services.Configure<StorageOptions>(configuration.GetSection(StorageOptions.Section));
        services.PostConfigure<StorageOptions>(o =>
            o.ReceiptsPath = Path.GetFullPath(o.ReceiptsPath, builder.Environment.ContentRootPath));

        services.AddInfrastructure(database);
        services.AddBank(configuration); // the test bank, or none: then the company pays with a file
        services.AddVatRegistry(configuration); // VAT numbers of vendors
        services.AddApplication(); // services with the business logic
        services.AddAccounts(configuration);
        services.AddCompanySignIn(configuration); // Microsoft, Google or none
        services.AddRequests(configuration);

        // /api/v1/health checks the database too
        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

        return builder;
    }

    /// <param name="app">The server.</param>
    /// <param name="openPages">Pages that anybody may open, so they are added before signing in is checked.</param>
    public static WebApplication UseExpenseFlow(this WebApplication app, Action? openPages = null)
    {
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

        openPages?.Invoke();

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

        return app;
    }
}
