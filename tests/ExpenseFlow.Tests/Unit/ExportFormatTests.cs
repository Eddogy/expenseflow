using System.Text;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Export;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Unit;

// Export formats: CSV for a Lithuanian Excel and protection from formulas.
public class ExportFormatTests
{
    private static MonthlyReportDto Report(string vendor) => new(
        2026, 9,
        [new MonthlyReportRow(1, new DateOnly(2026, 9, 14), 7, "Paulius Jankauskas", "Pardavimai", vendor, "LT100000001",
            "PRJ-1", ExpenseCategory.Fuel, DocumentType.CashReceipt, 12.4m, 21, 2.15m, 0m, 0m, ExpenseStatus.Approved, null, false)],
        [], 12.4m, 2.15m, 0m, 0m, [], 0m, 0m, new DateTime(2026, 9, 30, 0, 0, 0, DateTimeKind.Utc));

    [Fact]
    public void Csv_StartsWithBom_UsesSemicolonAndDecimalComma()
    {
        var bytes = EnglishByDefault.InLithuanian(() => new CsvExportFormat().Write(Report("Oktana, UAB")));

        Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, bytes[..3]); // UTF-8 BOM: Excel shows Lithuanian letters correctly
        var text = Encoding.UTF8.GetString(bytes);
        Assert.StartsWith("﻿sep=;", text); // Excel learns the separator whatever the region is
        Assert.Contains(";\"Oktana, UAB\";", text);
        Assert.Contains(";12,40;", text); // an amount with a comma
        Assert.Contains("Pardavėjas;Pardavėjo PVM kodas", text);
    }

    // Excel in English reads "12,40" as text, so the file follows the language of the person who downloads it
    [Fact]
    public void Csv_InEnglish_UsesDecimalPoint()
    {
        var text = Encoding.UTF8.GetString(new CsvExportFormat().Write(Report("Oktana, UAB")));

        Assert.Contains(";12.40;", text);
        Assert.Contains("Vendor;Vendor VAT no.", text);
        Assert.Contains("\"Till receipt\"", text);
    }

    [Theory]
    [InlineData("=HYPERLINK(1)")]
    [InlineData("+cmd")]
    [InlineData("-1+1")]
    [InlineData("@SUM(A1)")]
    public void Csv_NeutralizesFormulaInjection(string vendor)
    {
        var text = Encoding.UTF8.GetString(new CsvExportFormat().Write(Report(vendor)));

        Assert.Contains("\"'" + vendor, text); // an apostrophe in front: Excel does not run the formula
    }

    [Fact]
    public void Xml_EscapesSpecialCharacters()
    {
        var text = Encoding.UTF8.GetString(new XmlExportFormat().Write(Report("A & <B>")));

        Assert.DoesNotContain("A & <B>", text);
        Assert.Contains("A &amp; &lt;B&gt;", text);
    }
}
