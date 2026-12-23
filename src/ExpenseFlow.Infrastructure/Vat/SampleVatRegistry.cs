using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Seed;

namespace ExpenseFlow.Infrastructure.Vat;

/// <summary>
/// Only with demo data. The companies of the demo are made up, so a real register would call them all false: they are answered
/// here, and every other number goes to the real register.
/// </summary>
public sealed class SampleVatRegistry(IVatRegistry real) : IVatRegistry
{
    private static readonly Lazy<Task<Dictionary<string, VatRegistryAnswer>>> Samples = new(LoadAsync);

    public async Task<VatRegistryAnswer> FindAsync(string vatCode, CancellationToken ct = default) =>
        (await Samples.Value).TryGetValue(vatCode, out var sample) ? sample : await real.FindAsync(vatCode, ct);

    private static async Task<Dictionary<string, VatRegistryAnswer>> LoadAsync()
    {
        var data = await SeedData.LoadAsync();
        return data.Vendors.Select(v => (v.VatCode, v.Name, v.Address, v.City))
            .Concat(data.Registry.Select(r => (r.VatCode, r.Name, r.Address, r.City)))
            .ToDictionary(v => v.VatCode, v => new VatRegistryAnswer(VatRegistration.Registered, v.Name, $"{v.Address}, {v.City}"));
    }
}
