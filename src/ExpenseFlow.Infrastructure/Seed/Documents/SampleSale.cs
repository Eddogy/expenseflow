using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>One purchase as the seller's own system knows it: enough to print a till receipt or an invoice.</summary>
/// <param name="BuyerNamed">The buyer showed a company card, so the till printed the company on the receipt.</param>
public sealed record SampleSale(
    SampleParty Seller,
    SampleParty Buyer,
    SampleLogo Logo,
    string Number,
    DateTime SoldAt,
    IReadOnlyList<SampleLine> Lines,
    int VatRate,
    DocumentType Type,
    bool BuyerNamed = false)
{
    public decimal Total => Lines.Sum(line => line.Total);
    public decimal Vat => VatCalculator.FromGross(Total, VatRate);
    public decimal Net => Total - Vat;
}

/// <summary>Seller or buyer. Brand is the name on the sign, Name is the registered company name.</summary>
public sealed record SampleParty(string Name, string Brand, string Address, string CompanyCode, string VatCode);

public sealed record SampleLine(string Name, decimal Quantity, decimal Price, string? Unit)
{
    /// <summary>Rounded per line, the way tills do it, so the lines always add up to the total.</summary>
    public decimal Total => Math.Round(Quantity * Price, 2, MidpointRounding.AwayFromZero);
}

/// <summary>How the brand is drawn at the top. Different shops should not look like one template.</summary>
public enum SampleLogo
{
    Plain, // condensed capitals: buses, services
    Wide,  // heavy wide capitals: petrol stations
    Box,   // white letters on a black box: supermarkets
    Script, // handwriting: cafés and restaurants
}

public sealed record SampleFile(byte[] Content, string ContentType, string Extension);
