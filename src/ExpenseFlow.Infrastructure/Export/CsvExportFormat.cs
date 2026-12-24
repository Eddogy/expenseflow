using System.Globalization;
using System.Text;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Export;

/// <summary>CSV for the accounting program. UTF-8 with BOM and ";" between cells. Amounts have a comma in Lithuanian
/// and a dot in English, because that is what Excel in each language reads as a number.</summary>
public sealed class CsvExportFormat : IExportFormat
{
    public string Name => "csv";
    public string ContentType => "text/csv; charset=utf-8";
    public string FileExtension => ".csv";

    public byte[] Write(MonthlyReportDto report)
    {
        var csv = new StringBuilder();
        // "sep=;" makes Excel split by semicolons in every region, so "12,40" stays in one cell
        csv.Append("sep=;\r\n");
        AppendLine(csv, Array.ConvertAll<string, string>(
            [
                "No.", "Date", "Employee", "Department", "Vendor", "Vendor VAT no.", "Project", "Category",
                "Document", "Amount", "VAT rate", "VAT", "Reclaimable VAT", "Status", "Payment no.", "Paid with",
            ],
            Texts.Get));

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
                Text(r.PaymentReference),
                Text(Texts.Get(r.CompanyCard ? "Company's bank card" : "Employee's own money")));
        }

        AppendLine(csv, "", "", Text(Texts.Get("Total")), "", "", "", "", "", "",
            Money(report.TotalAmount), "", Money(report.TotalVat), Money(report.TotalDeductibleVat), "", "", "");

        var bom = Encoding.UTF8.GetPreamble();
        var body = Encoding.UTF8.GetBytes(csv.ToString());
        return [.. bom, .. body];
    }

    /// <summary>Protection from formulas in a CSV: text is always in quotes, and dangerous first characters
    /// (= + - @, tab, CR) get an apostrophe in front, so Excel does not run them as a formula.</summary>
    public static string Text(string? value)
    {
        var text = value ?? string.Empty;
        if (text.Length > 0 && "=+-@\t\r".Contains(text[0]))
        {
            text = "'" + text;
        }

        return "\"" + text.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";
    }

    private static string Money(decimal value) => value.ToString("0.00", Formats.Culture);

    private static void AppendLine(StringBuilder csv, params string[] cells) =>
        csv.Append(string.Join(';', cells)).Append("\r\n");
}
