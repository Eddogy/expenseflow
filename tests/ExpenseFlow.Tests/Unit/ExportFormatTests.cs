using System.Text;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Export;

namespace ExpenseFlow.Tests.Unit;

// Eksporto formatai: CSV lietuviškam Excel ir apsauga nuo formulių įterpimo.
public class ExportFormatTests
{
    private static MonthlyReportDto Report(string vendor) => new(
        2026, 9,
        [new MonthlyReportRow(1, new DateOnly(2026, 9, 14), 7, "Paulius Jankauskas", "Pardavimai", vendor, "LT100000001",
            "PRJ-1", ExpenseCategory.Degalai, DocumentType.KasosKvitas, 12.4m, 21, 2.15m, 0m, ExpenseStatus.Patvirtinta, null)],
        [], 12.4m, 2.15m, 0m, new DateTime(2026, 9, 30, 0, 0, 0, DateTimeKind.Utc));

    [Fact]
    public void Csv_StartsWithBom_UsesSemicolonAndDecimalComma()
    {
        var bytes = new CsvExportFormat().Write(Report("Oktana, UAB"));

        Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, bytes[..3]); // UTF-8 BOM: Excel teisingai rodo lietuviškas raides
        var text = Encoding.UTF8.GetString(bytes);
        Assert.StartsWith("﻿sep=;", text); // Excel sužino skirtuką nepriklausomai nuo regiono
        Assert.Contains(";\"Oktana, UAB\";", text);
        Assert.Contains(";12,40;", text); // suma su kableliu
    }

    [Theory]
    [InlineData("=HYPERLINK(1)")]
    [InlineData("+cmd")]
    [InlineData("-1+1")]
    [InlineData("@SUM(A1)")]
    public void Csv_NeutralizesFormulaInjection(string vendor)
    {
        var text = Encoding.UTF8.GetString(new CsvExportFormat().Write(Report(vendor)));

        Assert.Contains("\"'" + vendor, text); // priekinis apostrofas: Excel formulės nevykdo
    }

    [Fact]
    public void Xml_EscapesSpecialCharacters()
    {
        var text = Encoding.UTF8.GetString(new XmlExportFormat().Write(Report("A & <B>")));

        Assert.DoesNotContain("A & <B>", text);
        Assert.Contains("A &amp; &lt;B&gt;", text);
    }
}
