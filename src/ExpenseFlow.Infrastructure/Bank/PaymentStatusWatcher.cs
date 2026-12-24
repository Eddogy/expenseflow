using ExpenseFlow.Application.Services;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>
/// Asks the bank about unfinished orders in the background. An accountant may confirm a payment and close the browser at once,
/// and the expense still has to become paid.
/// </summary>
public sealed class PaymentStatusWatcher(IServiceScopeFactory scopes, TimeProvider time, ILogger<PaymentStatusWatcher> logger) : BackgroundService
{
    private static readonly TimeSpan Pause = TimeSpan.FromSeconds(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Pause, time);
        while (await WaitAsync(timer, stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<PaymentOrderUpdater>().AskAboutAllAsync(stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                // For example, the database is restarting. The next round will ask again
                logger.LogError(ex, "Could not check the open payment orders.");
            }
        }
    }

    private static async Task<bool> WaitAsync(PeriodicTimer timer, CancellationToken ct)
    {
        try
        {
            return await timer.WaitForNextTickAsync(ct);
        }
        catch (OperationCanceledException)
        {
            return false; // the program is stopping
        }
    }
}
