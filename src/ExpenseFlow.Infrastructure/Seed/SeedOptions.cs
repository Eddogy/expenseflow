namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Testinių duomenų nustatymai. DemoPassword – visų testinių paskyrų slaptažodis: jo NĖRA kode ar appsettings.json,
/// jis imamas iš `dotnet user-secrets` (kūrimui) arba aplinkos kintamojo (Docker), kad nepatektų į GitHub.
/// </summary>
public sealed class SeedOptions
{
    public const string Section = "Seed";
    public bool Enabled { get; set; }
    public string? DemoPassword { get; set; }
}
