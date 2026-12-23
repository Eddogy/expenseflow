using System.Net.Http.Json;
using System.Text.Json;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Vat;

/// <summary>
/// VIES, the free register of the European Commission: it passes the question on to the country itself. Only the number of
/// a company leaves our server, nothing about the person or the expense.
/// </summary>
public sealed class ViesVatRegistry(HttpClient http, IMemoryCache cache, ILogger<ViesVatRegistry> logger) : IVatRegistry
{
    // EL is Greece and XI is Northern Ireland. Other countries are not in the register at all
    private static readonly HashSet<string> Countries =
    [
        "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT",
        "NL", "PL", "PT", "RO", "SE", "SI", "SK", "XI",
    ];

    /// <summary>The form asks when the person presses "Find" and once more when saving, so an answer is kept for a while.</summary>
    private static readonly TimeSpan Fresh = TimeSpan.FromHours(1);

    public async Task<VatRegistryAnswer> FindAsync(string vatCode, CancellationToken ct = default)
    {
        if (vatCode.Length < 4 || !Countries.Contains(vatCode[..2]))
        {
            return VatRegistryAnswer.Unknown;
        }

        if (cache.TryGetValue(CacheKey(vatCode), out VatRegistryAnswer? known) && known is not null)
        {
            return known;
        }

        var answer = await AskAsync(vatCode, ct);
        if (answer.Registration != VatRegistration.Unknown)
        {
            cache.Set(CacheKey(vatCode), answer, Fresh); // silence is not kept: the next try may succeed
        }

        return answer;
    }

    private async Task<VatRegistryAnswer> AskAsync(string vatCode, CancellationToken ct)
    {
        try
        {
            using var response = await http.PostAsJsonAsync("check-vat-number", new Question(vatCode[..2], vatCode[2..]), ct);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("The VAT register answered {Status}.", (int)response.StatusCode);
                return VatRegistryAnswer.Unknown;
            }

            // A country that is down is told about with 200 and without "valid"
            var answer = await response.Content.ReadFromJsonAsync<Answer>(ct);
            return answer?.Valid switch
            {
                true => new VatRegistryAnswer(VatRegistration.Registered, Text(answer.Name), Text(answer.Address)),
                false => new VatRegistryAnswer(VatRegistration.NotRegistered),
                null => VatRegistryAnswer.Unknown,
            };
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or NotSupportedException || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            logger.LogWarning("The VAT register did not answer: {Reason}", ex.Message);
            return VatRegistryAnswer.Unknown;
        }
    }

    private static string CacheKey(string vatCode) => "vat:" + vatCode;

    /// <summary>"---" is how the register says that the country does not show it.</summary>
    private static string? Text(string? value) => string.IsNullOrWhiteSpace(value) || value.Trim('-', ' ').Length == 0 ? null : value.Trim();

    private sealed record Question(string CountryCode, string VatNumber);

    private sealed record Answer(bool? Valid, string? Name, string? Address);
}
