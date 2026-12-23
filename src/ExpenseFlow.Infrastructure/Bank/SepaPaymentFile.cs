using System.Globalization;
using System.Text;
using System.Xml;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;

namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>
/// A payment order as a SEPA file (ISO 20022, pain.001.001.09), which the website of any European bank can read. This is how a company
/// pays without any contract about programs talking to its bank. Written after the published guides of Luminor and SEB.
/// </summary>
public sealed class SepaPaymentFile : IPaymentFile
{
    private const string Schema = "urn:iso:std:iso:20022:tech:xsd:pain.001.001.09";

    // The longest texts the banks accept
    private const int MaxName = 70;
    private const int MaxPurpose = 140;

    /// <summary>Besides plain Latin letters and digits. Banks in Lithuania also pass on Lithuanian letters in names and purposes.</summary>
    private const string OtherAllowed = "/-?:().,'+ ąčęėįšųūžĄČĘĖĮŠŲŪŽ";

    public string ContentType => "application/xml";
    public string FileExtension => ".xml";

    public byte[] Write(BankOrder order, CompanyOptions payFrom, DateTime createdAt)
    {
        var count = order.Lines.Count.ToString(CultureInfo.InvariantCulture);
        var total = Money(order.Lines.Sum(l => l.Amount));
        var settings = new XmlWriterSettings { Indent = true, Encoding = new UTF8Encoding(false) };
        using var stream = new MemoryStream();
        using (var xml = XmlWriter.Create(stream, settings))
        {
            xml.WriteStartElement("Document", Schema);
            xml.WriteStartElement("CstmrCdtTrfInitn");

            // The number of the order is the number of the file, so a bank refuses the same file given to it twice
            xml.WriteStartElement("GrpHdr");
            xml.WriteElementString("MsgId", order.Number);
            xml.WriteElementString("CreDtTm", createdAt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture));
            xml.WriteElementString("NbOfTxs", count);
            xml.WriteElementString("CtrlSum", total);
            Element(xml, "InitgPty", () => xml.WriteElementString("Nm", Text(payFrom.Name, MaxName)));
            xml.WriteEndElement();

            // Who pays, from which account and when
            xml.WriteStartElement("PmtInf");
            xml.WriteElementString("PmtInfId", order.Number);
            xml.WriteElementString("PmtMtd", "TRF");
            xml.WriteElementString("NbOfTxs", count);
            xml.WriteElementString("CtrlSum", total);
            Element(xml, "PmtTpInf", () => Element(xml, "SvcLvl", () => xml.WriteElementString("Cd", "SEPA")));
            Element(xml, "ReqdExctnDt", () => xml.WriteElementString("Dt", createdAt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)));
            Element(xml, "Dbtr", () => xml.WriteElementString("Nm", Text(payFrom.Name, MaxName)));
            Account(xml, "DbtrAcct", payFrom.Iban);
            WritePayersBank(xml, payFrom.Bic);
            xml.WriteElementString("ChrgBr", "SLEV"); // each side pays its own bank, the only choice in SEPA

            foreach (var line in order.Lines)
            {
                WriteTransfer(xml, line);
            }

            xml.WriteEndElement();
            xml.WriteEndElement();
            xml.WriteEndElement();
        }

        return stream.ToArray();
    }

    private static void WriteTransfer(XmlWriter xml, BankOrderLine line)
    {
        xml.WriteStartElement("CdtTrfTxInf");
        Element(xml, "PmtId", () => xml.WriteElementString("EndToEndId", line.EndToEndId));
        Element(xml, "Amt", () =>
        {
            xml.WriteStartElement("InstdAmt");
            xml.WriteAttributeString("Ccy", "EUR");
            xml.WriteString(Money(line.Amount));
            xml.WriteEndElement();
        });
        Element(xml, "Cdtr", () => xml.WriteElementString("Nm", Text(line.Name, MaxName)));
        Account(xml, "CdtrAcct", line.Iban);
        Element(xml, "RmtInf", () => xml.WriteElementString("Ustrd", Text(line.Purpose, MaxPurpose)));
        xml.WriteEndElement();
    }

    /// <summary>The element is required, but most banks find themselves from the IBAN. SEB wants its code (BIC) written out.</summary>
    private static void WritePayersBank(XmlWriter xml, string bic) =>
        Element(xml, "DbtrAgt", () => Element(xml, "FinInstnId", () =>
        {
            if (string.IsNullOrWhiteSpace(bic))
            {
                Element(xml, "Othr", () => xml.WriteElementString("Id", "NOTPROVIDED"));
            }
            else
            {
                xml.WriteElementString("BICFI", bic.Trim().ToUpperInvariant());
            }
        }));

    private static void Account(XmlWriter xml, string name, string iban) =>
        Element(xml, name, () => Element(xml, "Id", () =>
            xml.WriteElementString("IBAN", iban.Replace(" ", string.Empty, StringComparison.Ordinal).ToUpperInvariant())));

    /// <summary>An element with others inside: closed even when the content is written in several steps.</summary>
    private static void Element(XmlWriter xml, string name, Action content)
    {
        xml.WriteStartElement(name);
        content();
        xml.WriteEndElement();
    }

    private static string Money(decimal amount) => amount.ToString("0.00", CultureInfo.InvariantCulture);

    /// <summary>
    /// Only letters every bank knows: "José & Müller" → "Jose Muller". One strange character would otherwise stop the whole file.
    /// </summary>
    private static string Text(string value, int maxLength)
    {
        var text = new StringBuilder();
        var whole = string.Concat(value.EnumerateRunes()).Normalize(NormalizationForm.FormC); // half of a broken emoji would throw here
        foreach (var letter in whole.EnumerateRunes())
        {
            // "é" is taken apart into "e" and its accent, and the accent is dropped
            var plain = letter.ToString().Normalize(NormalizationForm.FormD)[0];
            text.Append(letter.IsBmp && IsAllowed((char)letter.Value) ? (char)letter.Value : IsAllowed(plain) ? plain : ' ');
        }

        var clean = string.Join(' ', text.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
        return clean.Length <= maxLength ? clean : clean[..maxLength].TrimEnd();
    }

    private static bool IsAllowed(char c) => char.IsAsciiLetterOrDigit(c) || OtherAllowed.Contains(c, StringComparison.Ordinal);
}
