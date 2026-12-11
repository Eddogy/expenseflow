using System.Globalization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ExpenseFlow.Infrastructure.Reports;

/// <summary>Mėnesio ataskaita PDF formatu su QuestPDF: suvestinė pagal skyrius ir darbuotojus, po jos – išlaidų lentelė.
/// QuestPDF turi įtrauktą „Lato“ šriftą su lietuviškomis raidėmis, todėl PDF vienodas ir Windows, ir Docker'yje.</summary>
public sealed class PdfReportGenerator : IPdfReportGenerator
{
    private static readonly CultureInfo Lt = CultureInfo.GetCultureInfo("lt-LT");

    static PdfReportGenerator()
    {
        // Community licencija – nemokama asmenims, nekomercinėms organizacijoms ir įmonėms, kurių metinė apyvarta
        // iki 1 mln. USD (mūsų klientas – maža įmonė). Didesnei įmonei reikia mokamos QuestPDF licencijos (E4).
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public byte[] Generate(MonthlyReportDto report)
    {
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(1.5f, Unit.Centimetre);
                page.DefaultTextStyle(style => style.FontSize(9));

                page.Header().Column(column =>
                {
                    column.Item().Text("ExpenseFlow – mėnesio išlaidų ataskaita").SemiBold().FontSize(14);
                    column.Item().Text(Subtitle(report));
                });

                page.Content().PaddingVertical(10).Column(column =>
                {
                    column.Spacing(6);

                    // 1. Suvestinė pagal skyrius ir darbuotojus: skyriaus eilutė paryškinta, po ja – jo darbuotojai.
                    column.Item().Text("Suvestinė pagal skyrius ir darbuotojus").SemiBold().FontSize(11);
                    column.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.RelativeColumn(3);  // Skyrius / darbuotojas
                            columns.ConstantColumn(60); // Išlaidų
                            columns.ConstantColumn(80); // Suma
                            columns.ConstantColumn(70); // PVM
                            columns.ConstantColumn(90); // Atskaitomas PVM
                        });

                        table.Header(header =>
                        {
                            foreach (var title in new[] { "Skyrius / darbuotojas", "Išlaidų", "Suma", "PVM", "Atskaitomas PVM" })
                            {
                                header.Cell().Element(HeaderCell).Text(title).SemiBold();
                            }
                        });

                        foreach (var department in report.Departments)
                        {
                            table.Cell().Element(Cell).Text(department.Department).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Count(department.ExpenseCount)).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Money(department.Amount)).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Money(department.VatAmount)).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Money(department.DeductibleVat)).SemiBold();

                            foreach (var employee in department.Employees)
                            {
                                table.Cell().Element(Cell).PaddingLeft(12).Text(employee.EmployeeName);
                                table.Cell().Element(Cell).AlignRight().Text(Count(employee.ExpenseCount));
                                table.Cell().Element(Cell).AlignRight().Text(Money(employee.Amount));
                                table.Cell().Element(Cell).AlignRight().Text(Money(employee.VatAmount));
                                table.Cell().Element(Cell).AlignRight().Text(Money(employee.DeductibleVat));
                            }
                        }

                        table.Cell().Element(Cell).Text("Iš viso").SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Count(report.Rows.Count)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Money(report.TotalAmount)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Money(report.TotalVat)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Money(report.TotalDeductibleVat)).SemiBold();
                    });

                    // 2. Visos mėnesio išlaidos.
                    column.Item().PaddingTop(10).Text("Išlaidos").SemiBold().FontSize(11);
                    column.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(32);   // Nr.
                            columns.ConstantColumn(58);   // Data
                            columns.RelativeColumn(2);    // Darbuotojas
                            columns.RelativeColumn(2);    // Pardavėjas
                            columns.ConstantColumn(70);   // Projektas
                            columns.RelativeColumn(1.5f); // Dokumentas
                            columns.ConstantColumn(60);   // Suma
                            columns.ConstantColumn(40);   // Tarifas
                            columns.ConstantColumn(55);   // PVM
                            columns.ConstantColumn(65);   // Atskaitomas PVM
                        });

                        table.Header(header =>
                        {
                            foreach (var title in new[] { "Nr.", "Data", "Darbuotojas", "Pardavėjas", "Projektas", "Dokumentas", "Suma", "PVM %", "PVM", "Atskaitomas PVM" })
                            {
                                header.Cell().Element(HeaderCell).Text(title).SemiBold();
                            }
                        });

                        foreach (var r in report.Rows)
                        {
                            table.Cell().Element(Cell).Text(r.ExpenseId.ToString(CultureInfo.InvariantCulture));
                            table.Cell().Element(Cell).Text(r.ExpenseDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
                            table.Cell().Element(Cell).Text(r.EmployeeName);
                            table.Cell().Element(Cell).Text(r.VendorName);
                            table.Cell().Element(Cell).Text(r.ProjectCode);
                            table.Cell().Element(Cell).Text(Labels.Of(r.DocumentType));
                            table.Cell().Element(Cell).AlignRight().Text(Money(r.Amount));
                            table.Cell().Element(Cell).AlignRight().Text($"{r.VatRate} %");
                            table.Cell().Element(Cell).AlignRight().Text(Money(r.VatAmount));
                            table.Cell().Element(Cell).AlignRight().Text(Money(r.DeductibleVat));
                        }

                        // Sumos eilutė
                        table.Cell().ColumnSpan(6).Element(Cell).Text("Iš viso").SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Money(report.TotalAmount)).SemiBold();
                        table.Cell().Element(Cell).Text(string.Empty);
                        table.Cell().Element(Cell).AlignRight().Text(Money(report.TotalVat)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Money(report.TotalDeductibleVat)).SemiBold();
                    });
                });

                page.Footer().AlignCenter().Text(text =>
                {
                    text.Span("Puslapis ");
                    text.CurrentPageNumber();
                    text.Span(" iš ");
                    text.TotalPages();
                });
            });
        });

        return document.GeneratePdf();
    }

    /// <summary>Laikotarpis ir sugeneravimo laikas. Žmogui – Lietuvos laiku (A5, E4); DTO, CSV ir XML lieka UTC.</summary>
    public static string Subtitle(MonthlyReportDto report) =>
        $"Laikotarpis: {report.Year}-{report.Month:00}. Sugeneruota: " +
        $"{LtTime.ToLocal(report.GeneratedAt).ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture)} (Lietuvos laiku).";

    private static string Money(decimal value) => value.ToString("N2", Lt) + " €";

    private static string Count(int value) => value.ToString(CultureInfo.InvariantCulture);

    private static IContainer HeaderCell(IContainer container) =>
        container.BorderBottom(1).BorderColor(Colors.Grey.Darken1).PaddingVertical(3).PaddingHorizontal(2);

    private static IContainer Cell(IContainer container) =>
        container.BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).PaddingVertical(2).PaddingHorizontal(2);
}
