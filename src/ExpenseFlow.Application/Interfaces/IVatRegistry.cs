namespace ExpenseFlow.Application.Interfaces;

/// <summary>Name and Address are empty when the country does not show them (Germany and Spain, for example).</summary>
public sealed record VatRegistryAnswer(VatRegistration Registration, string? Name = null, string? Address = null)
{
    public static readonly VatRegistryAnswer Unknown = new(VatRegistration.Unknown);
}

/// <summary>
/// The register of VAT payers. It never throws when the register is down: a person can still type everything in,
/// so "unknown" is an answer like any other.
/// </summary>
public interface IVatRegistry
{
    /// <param name="vatCode">With the letters of the country and without spaces: LT100001234.</param>
    /// <param name="ct">Stops the call.</param>
    Task<VatRegistryAnswer> FindAsync(string vatCode, CancellationToken ct = default);
}
