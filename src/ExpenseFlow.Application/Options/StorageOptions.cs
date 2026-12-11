namespace ExpenseFlow.Application.Options;

/// <summary>Čekių failų vieta diske (už wwwroot ribų, kad failų negalėtų atsisiųsti tiesiog įvedus adresą).</summary>
public sealed class StorageOptions
{
    public const string Section = "Storage";

    /// <summary>Kuriant – App_Data/receipts (Program.cs paverčia pilnu keliu), Docker'yje – prijungtas tomas.</summary>
    public string ReceiptsPath { get; set; } = "App_Data/receipts";
}
