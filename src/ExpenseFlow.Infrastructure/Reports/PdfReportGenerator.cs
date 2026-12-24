using System.Globalization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ExpenseFlow.Infrastructure.Reports;

/// <summary>The monthly report as a PDF made with QuestPDF: a summary by department and employee, then the table of expenses.
/// QuestPDF has the "Lato" font with Lithuanian letters inside, so the PDF is the same on Windows and in Docker.</summary>
public sealed class PdfReportGenerator : IPdfReportGenerator
{
    static PdfReportGenerator()
    {
        // The Community licence is free for individuals, non-profit organisations and companies with a yearly revenue
        // under 1 million USD (our client is a small company). A larger one needs a paid QuestPDF licence.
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
                    column.Item().Text("ExpenseFlow – " + Texts.Get("Monthly expense report")).SemiBold().FontSize(14);
                    column.Item().Text(Subtitle(report));
                });

                page.Content().PaddingVertical(10).Column(column =>
                {
                    column.Spacing(6);

                    // 1. A summary by department and employee: the row of a department is bold, its employees are below it.
                    column.Item().Text(Texts.Get("Summary by department and employee")).SemiBold().FontSize(11);
                    column.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.RelativeColumn(3);  // Department / employee
                            columns.ConstantColumn(60); // Expenses
                            columns.ConstantColumn(80); // Amount
                            columns.ConstantColumn(70); // VAT
                            columns.ConstantColumn(90); // Reclaimable VAT
                        });

                        table.Header(header =>
                        {
                            foreach (var title in new[] { "Department / employee", "Expenses", "Amount", "VAT", "Reclaimable VAT" })
                            {
                                header.Cell().Element(HeaderCell).Text(Texts.Get(title)).SemiBold();
                            }
                        });

                        foreach (var department in report.Departments)
                        {
                            table.Cell().Element(Cell).Text(department.Department).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Count(department.ExpenseCount)).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Money(department.Amount)).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Money(department.VatAmount)).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Money(department.DeductibleVat)).SemiBold();

                            foreach (var employee in department.Employees)
                            {
                                table.Cell().Element(Cell).PaddingLeft(12).Text(employee.EmployeeName);
                                table.Cell().Element(Cell).AlignRight().Text(Count(employee.ExpenseCount));
                                table.Cell().Element(Cell).AlignRight().Text(Formats.Money(employee.Amount));
                                table.Cell().Element(Cell).AlignRight().Text(Formats.Money(employee.VatAmount));
                                table.Cell().Element(Cell).AlignRight().Text(Formats.Money(employee.DeductibleVat));
                            }
                        }

                        table.Cell().Element(Cell).Text(Texts.Get("Total")).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Count(report.Rows.Count)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Formats.Money(report.TotalAmount)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Formats.Money(report.TotalVat)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Formats.Money(report.TotalDeductibleVat)).SemiBold();
                    });

                    // 2. All expenses of the month.
                    column.Item().PaddingTop(10).Text(Texts.Get("Expenses")).SemiBold().FontSize(11);
                    column.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(32);   // No.
                            columns.ConstantColumn(58);   // Date
                            columns.RelativeColumn(2);    // Employee
                            columns.RelativeColumn(2);    // Vendor
                            columns.ConstantColumn(70);   // Project
                            columns.RelativeColumn(1.5f); // Document
                            columns.ConstantColumn(60);   // Amount
                            columns.ConstantColumn(40);   // VAT rate
                            columns.ConstantColumn(55);   // VAT
                            columns.ConstantColumn(65);   // Reclaimable VAT
                        });

                        table.Header(header =>
                        {
                            foreach (var title in new[] { "No.", "Date", "Employee", "Vendor", "Project", "Document", "Amount", "VAT rate", "VAT", "Reclaimable VAT" })
                            {
                                header.Cell().Element(HeaderCell).Text(Texts.Get(title)).SemiBold();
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
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Money(r.Amount));
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Percent(r.VatRate));
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Money(r.VatAmount));
                            table.Cell().Element(Cell).AlignRight().Text(Formats.Money(r.DeductibleVat));
                        }

                        // The row with the totals
                        table.Cell().ColumnSpan(6).Element(Cell).Text(Texts.Get("Total")).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Formats.Money(report.TotalAmount)).SemiBold();
                        table.Cell().Element(Cell).Text(string.Empty);
                        table.Cell().Element(Cell).AlignRight().Text(Formats.Money(report.TotalVat)).SemiBold();
                        table.Cell().Element(Cell).AlignRight().Text(Formats.Money(report.TotalDeductibleVat)).SemiBold();
                    });

                    if (report.TotalCompanyCard > 0)
                    {
                        column.Item().Text(Texts.Get("Paid with the company's bank card: {0}. The employees' own money: {1}.",
                            Formats.Money(report.TotalCompanyCard), Formats.Money(report.TotalAmount - report.TotalCompanyCard)));
                    }
                });

                page.Footer().AlignCenter().Text(text =>
                {
                    text.Span(Texts.Get("Page "));
                    text.CurrentPageNumber();
                    text.Span(Texts.Get(" of "));
                    text.TotalPages();
                });
            });
        });

        return document.GeneratePdf();
    }

    /// <summary>The period and the time the report was made. Lithuanian time for people; the DTO, CSV and XML stay in UTC.</summary>
    public static string Subtitle(MonthlyReportDto report) =>
        Texts.Get("Period: {0}. Created: {1} (Lithuanian time).", $"{report.Year}-{report.Month:00}",
            LtTime.ToLocal(report.GeneratedAt).ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture));

    private static string Count(int value) => value.ToString(CultureInfo.InvariantCulture);

    private static IContainer HeaderCell(IContainer container) =>
        container.BorderBottom(1).BorderColor(Colors.Grey.Darken1).PaddingVertical(3).PaddingHorizontal(2);

    private static IContainer Cell(IContainer container) =>
        container.BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).PaddingVertical(2).PaddingHorizontal(2);
}
