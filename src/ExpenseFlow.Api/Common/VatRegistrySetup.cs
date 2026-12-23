using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Vat;

namespace ExpenseFlow.Api.Common;

/// <summary>Chooses where VAT numbers are checked: the European register, or nowhere for a server without internet.</summary>
public static class VatRegistrySetup
{
    /// <summary>A person waits for the answer, and the form works without it too.</summary>
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(6);

    public static IServiceCollection AddVatRegistry(this IServiceCollection services, IConfiguration configuration)
    {
        var options = configuration.GetSection(VatRegistryOptions.Section).Get<VatRegistryOptions>() ?? new VatRegistryOptions();
        services.AddMemoryCache();
        services.AddSingleton<NoVatRegistry>();
        if (options.IsSet)
        {
            services.AddHttpClient<ViesVatRegistry>(http =>
            {
                http.BaseAddress = new Uri(options.Url.TrimEnd('/') + "/");
                http.Timeout = Patience;
            });
        }

        var withSamples = configuration.GetValue<bool>("Seed:Enabled");
        services.AddTransient<IVatRegistry>(provider =>
        {
            IVatRegistry registry = options.IsSet ? provider.GetRequiredService<ViesVatRegistry>() : provider.GetRequiredService<NoVatRegistry>();
            return withSamples ? new SampleVatRegistry(registry) : registry;
        });
        return services;
    }
}
