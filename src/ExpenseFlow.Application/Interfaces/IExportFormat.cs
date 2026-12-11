namespace ExpenseFlow.Application.Interfaces;

/// <summary>Eksporto formatas buhalterinei programai (strategija): CSV, XML. Naujas formatas – nauja klasė.</summary>
public interface IExportFormat
{
    /// <summary>Formato pavadinimas adrese: „csv“, „xml“.</summary>
    string Name { get; }
    string ContentType { get; }
    string FileExtension { get; }
    byte[] Write(MonthlyReportDto report);
}
