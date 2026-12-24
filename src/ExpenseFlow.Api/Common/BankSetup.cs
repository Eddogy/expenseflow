using System.Net.Http.Headers;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure.Bank;

namespace ExpenseFlow.Api.Common;

/// <summary>Chooses the bank from the settings. Another bank is another class and one more line here.</summary>
public static class BankSetup
{
    /// <summary>The accountant waits for this answer, so it cannot take the usual 100 seconds.</summary>
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(10);

    public static IServiceCollection AddBank(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<CompanyOptions>(configuration.GetSection(CompanyOptions.Section));
        services.Configure<BankOptions>(configuration.GetSection(BankOptions.Section));

        var bank = configuration.GetSection(BankOptions.Section).Get<BankOptions>() ?? new BankOptions();
        if (!bank.IsSet)
        {
            services.AddSingleton<IBankGateway, NoBankGateway>();
            return services;
        }

        if (!IsWebAddress(bank.BaseUrl) || !IsWebAddress(bank.ReturnUrl))
        {
            throw new InvalidOperationException("Bank:BaseUrl and Bank:ReturnUrl must be full web addresses.");
        }

        services.AddHttpClient<IBankGateway, TestBankGateway>(http =>
        {
            http.BaseAddress = new Uri(bank.BaseUrl.TrimEnd('/') + "/");
            http.Timeout = Patience;
            if (bank.ApiKey.Length > 0)
            {
                http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", bank.ApiKey);
            }
        });
        if (bank.CheckInBackground)
        {
            services.AddHostedService<PaymentStatusWatcher>();
        }

        return services;
    }

    private static bool IsWebAddress(string text) =>
        Uri.TryCreate(text, UriKind.Absolute, out var address) && address.Scheme is "http" or "https";
}
