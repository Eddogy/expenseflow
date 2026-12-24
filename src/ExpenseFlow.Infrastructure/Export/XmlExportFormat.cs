using System.Globalization;
using System.Text;
using System.Xml;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Export;

/// <summary>Export as XML. Written through XmlWriter, which encodes special characters itself.
/// Numbers and dates do not depend on the language (InvariantCulture), because a program reads the file and not a person.</summary>
public sealed class XmlExportFormat : IExportFormat
{
    public string Name => "xml";
    public string ContentType => "application/xml";
    public string FileExtension => ".xml";

    public byte[] Write(MonthlyReportDto report)
    {
        var settings = new XmlWriterSettings { Indent = true, Encoding = new UTF8Encoding(false) };
        using var stream = new MemoryStream();
        using (var xml = XmlWriter.Create(stream, settings))
        {
            xml.WriteStartDocument();
            xml.WriteStartElement("ExpenseReport");
            xml.WriteAttributeString("year", Number(report.Year));
            xml.WriteAttributeString("month", Number(report.Month));
            xml.WriteAttributeString("generatedAt", report.GeneratedAt.ToString("O", CultureInfo.InvariantCulture));

            foreach (var r in report.Rows)
            {
                xml.WriteStartElement("Expense");
                xml.WriteElementString("Id", Number(r.ExpenseId));
                xml.WriteElementString("Date", r.ExpenseDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
                xml.WriteElementString("Employee", Text(r.EmployeeName));
                xml.WriteElementString("Department", Text(r.Department));
                xml.WriteElementString("Vendor", Text(r.VendorName));
                xml.WriteElementString("VendorVatCode", Text(r.VendorVatCode));
                xml.WriteElementString("Project", Text(r.ProjectCode));
                xml.WriteElementString("Category", r.Category.ToString());
                xml.WriteElementString("DocumentType", r.DocumentType.ToString());
                xml.WriteElementString("Amount", Money(r.Amount));
                xml.WriteElementString("VatRate", Number(r.VatRate));
                xml.WriteElementString("VatAmount", Money(r.VatAmount));
                xml.WriteElementString("DeductibleVat", Money(r.DeductibleVat));
                xml.WriteElementString("Status", r.Status.ToString());
                xml.WriteElementString("PaidWith", r.CompanyCard ? "CompanyCard" : "OwnMoney");
                if (r.PaymentReference is not null)
                {
                    xml.WriteElementString("PaymentReference", Text(r.PaymentReference));
                }

                xml.WriteEndElement();
            }

            xml.WriteStartElement("Totals");
            xml.WriteElementString("Amount", Money(report.TotalAmount));
            xml.WriteElementString("VatAmount", Money(report.TotalVat));
            xml.WriteElementString("DeductibleVat", Money(report.TotalDeductibleVat));
            xml.WriteEndElement();

            xml.WriteEndElement();
            xml.WriteEndDocument();
        }

        return stream.ToArray();
    }

    private static string Number(int value) => value.ToString(CultureInfo.InvariantCulture);

    /// <summary>XML 1.0 does not allow control characters (e.g. \u0001): XmlWriter would throw, and the export of the whole
    /// month would end in a 500. Such characters are skipped; new records with them are refused by the form checks.</summary>
    private static string Text(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        var builder = new StringBuilder(value.Length);
        for (var i = 0; i < value.Length; i++)
        {
            var c = value[i];
            if (char.IsHighSurrogate(c) && i + 1 < value.Length && char.IsLowSurrogate(value[i + 1]))
            {
                builder.Append(c).Append(value[++i]); // a valid pair of characters (e.g. an emoji) is allowed
            }
            else if (XmlConvert.IsXmlChar(c))
            {
                builder.Append(c);
            }
        }

        return builder.ToString();
    }

    private static string Money(decimal value) => value.ToString("0.00", CultureInfo.InvariantCulture);
}
