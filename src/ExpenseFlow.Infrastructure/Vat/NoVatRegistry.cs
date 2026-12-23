using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Vat;

/// <summary>For a server without internet: nothing is known about any number, and nobody is stopped by it.</summary>
public sealed class NoVatRegistry : IVatRegistry
{
    public Task<VatRegistryAnswer> FindAsync(string vatCode, CancellationToken ct = default) => Task.FromResult(VatRegistryAnswer.Unknown);
}
