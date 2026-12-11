using System.Globalization;
using System.Text;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Export;

/// <summary>CSV eksportas buhalterinei programai (FR-12).
/// UTF-8 su BOM, skirtukas „;“, sumos su kableliu – taip lietuviškas Excel failą atidaro teisingai.</summary>
public sealed class CsvExportFormat : IExportFormat
{
    private static readonly CultureInfo Lt = CultureInfo.GetCultureInfo("lt-LT");

    public string Name => "csv";
    public string ContentType => "text/csv; charset=utf-8";
    public string FileExtension => ".csv";

    public byte[] Write(MonthlyReportDto report)
    {
        var csv = new StringBuilder();
        // Pirma eilutė „sep=;“ – Excel pagal ją žino stulpelių skirtuką nepriklausomai nuo kompiuterio regiono nustatymų
        // (angliškame Excel skirtukas būtų kablelis, ir sumos „12,40“ suskiltų į du langelius). Pati eilutė Excel'e nerodoma.
        csv.Append("sep=;\r\n");
        AppendLine(csv,
            "Nr.", "Data", "Darbuotojas", "Skyrius", "Pardavėjas", "Pardavėjo PVM kodas", "Projektas",
            "Kategorija", "Dokumentas", "Suma", "PVM tarifas", "PVM", "Atskaitomas PVM", "Būsena", "Mokėjimo Nr.");

        foreach (var r in report.Rows)
        {
            AppendLine(csv,
                r.ExpenseId.ToString(CultureInfo.InvariantCulture),
                r.ExpenseDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                Text(r.EmployeeName),
                Text(r.Department),
                Text(r.VendorName),
                Text(r.VendorVatCode),
                Text(r.ProjectCode),
                Text(Labels.Of(r.Category)),
                Text(Labels.Of(r.DocumentType)),
                Money(r.Amount),
                r.VatRate.ToString(CultureInfo.InvariantCulture),
                Money(r.VatAmount),
                Money(r.DeductibleVat),
                Text(Labels.Of(r.Status)),
                Text(r.PaymentReference));
        }

        AppendLine(csv, "", "", Text("Iš viso"), "", "", "", "", "", "",
            Money(report.TotalAmount), "", Money(report.TotalVat), Money(report.TotalDeductibleVat), "", "");

        var bom = Encoding.UTF8.GetPreamble();
        var body = Encoding.UTF8.GetBytes(csv.ToString());
        return [.. bom, .. body];
    }

    /// <summary>A05 (CSV formulių įterpimas): tekstas visada kabutėse, o pavojingi pirmieji simboliai
    /// (= + - @, tabuliacija, CR) neutralizuojami priekiniu apostrofu – Excel jų nevykdys kaip formulės.</summary>
    public static string Text(string? value)
    {
        var text = value ?? string.Empty;
        if (text.Length > 0 && "=+-@\t\r".Contains(text[0]))
        {
            text = "'" + text;
        }

        return "\"" + text.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";
    }

    private static string Money(decimal value) => value.ToString("0.00", Lt);

    private static void AppendLine(StringBuilder csv, params string[] cells) =>
        csv.Append(string.Join(';', cells)).Append("\r\n");
}
