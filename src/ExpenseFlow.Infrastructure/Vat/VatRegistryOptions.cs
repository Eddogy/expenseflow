namespace ExpenseFlow.Infrastructure.Vat;

/// <summary>Where VAT numbers are checked. Empty Url means nowhere: vendors are then typed in by hand.</summary>
public sealed class VatRegistryOptions
{
    public const string Section = "VatRegistry";

    public string Url { get; set; } = string.Empty;

    public bool IsSet => !string.IsNullOrWhiteSpace(Url);
}
