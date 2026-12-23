namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>Demo data settings. Must stay off on a server with real data.</summary>
public sealed class SeedOptions
{
    public const string Section = "Seed";

    public bool Enabled { get; set; }

    /// <summary>
    /// Password of all demo accounts. It is never in the code or appsettings.json: it comes from user secrets
    /// or an environment variable, so it cannot reach GitHub.
    /// </summary>
    public string? DemoPassword { get; set; }

    /// <summary>Whether to draw receipt photos and invoices for the demo expenses. Tests turn it off to run faster.</summary>
    public bool Documents { get; set; } = true;
}
