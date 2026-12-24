namespace ExpenseFlow.Application.Options;

/// <summary>Where document files are on the disk (outside wwwroot, so that nobody can download them by typing an address).</summary>
public sealed class StorageOptions
{
    public const string Section = "Storage";

    /// <summary>App_Data/receipts in development (Program.cs turns it into a full path), a mounted volume in Docker.</summary>
    public string ReceiptsPath { get; set; } = "App_Data/receipts";
}
