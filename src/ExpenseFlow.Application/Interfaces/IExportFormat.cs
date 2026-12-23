namespace ExpenseFlow.Application.Interfaces;

/// <summary>An export format for accounting software (strategy): CSV, XML. A new format is a new class.</summary>
public interface IExportFormat
{
    /// <summary>The name of the format in the address: "csv", "xml".</summary>
    string Name { get; }
    string ContentType { get; }
    string FileExtension { get; }
    byte[] Write(MonthlyReportDto report);
}
