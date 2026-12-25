using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>One purchase as the seller's own system knows it: enough to print a till receipt or an invoice.</summary>
/// <param name="Category">Decides what the invoice looks like.</param>
/// <param name="Person">Who slept, flew or rode; stands on hotel bills and tickets.</param>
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
    bool BuyerNamed = false,
    ExpenseCategory Category = ExpenseCategory.Other,
    string? Person = null)
{
    public decimal Total => Lines.Sum(line => line.Total);
    public decimal Vat => VatCalculator.FromGross(Total, VatRate);
    public decimal Net => Total - Vat;

    /// <summary>
    /// Card numbers, tables and seats belong to the document, so the same one always gets the same.
    /// string.GetHashCode is different on every start, therefore a simple hash of our own.
    /// </summary>
    public Random Details() => new((Seller.CompanyCode + Number).Aggregate(17, (hash, c) => unchecked(hash * 31 + c)));
}

/// <summary>Seller or buyer. Brand is the name on the sign, Name is the registered company name.</summary>
/// <param name="Mark">The drawing next to the name on invoices: a file of Assets, mark-….svg.</param>
public sealed record SampleParty(string Name, string Brand, string Address, string CompanyCode, string VatCode, string? Mark = null, string Colour = "#17201c");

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
