using Microsoft.AspNetCore.Authentication.Cookies;

namespace ExpenseFlow.Api.Auth;

/// <summary>
/// Foninės užklausos (antraštė X-Background-Refresh: 1) sesijos nepratęsia. Kitaip svetainės varpelis kas minutę
/// pratęstų 30 min. sesiją ir palikta atidaryta svetainė niekada neatsijungtų (NF17).
/// </summary>
public static class BackgroundRefresh
{
    public const string HeaderName = "X-Background-Refresh";

    public static bool IsBackground(HttpRequest request) =>
        string.Equals(request.Headers[HeaderName], "1", StringComparison.Ordinal);

    /// <summary>Kviesti po Identity nustatymų, nes apgaubiamas jo OnValidatePrincipal.</summary>
    public static void Apply(CookieAuthenticationOptions options)
    {
        options.Events.OnCheckSlidingExpiration = context =>
        {
            if (IsBackground(context.Request))
            {
                context.ShouldRenew = false;
            }

            return Task.CompletedTask;
        };

        // Identity kas minutę patikrina paskyrą ir perrašo slapuką – tai irgi pratęstų sesiją.
        // Patikra lieka, tik foninei užklausai slapukas neatnaujinamas.
        var identityCheck = options.Events.OnValidatePrincipal;
        options.Events.OnValidatePrincipal = async context =>
        {
            await identityCheck(context);
            if (IsBackground(context.Request))
            {
                context.ShouldRenew = false;
            }
        };
    }
}
