using System.Xml;
using System.Xml.Linq;
using System.Xml.Schema;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure.Bank;

namespace ExpenseFlow.Tests.Unit;

// The file goes to a real bank, so it is checked with the official schema and not only by eye.
public class SepaPaymentFileTests
{
    private static readonly XNamespace Ns = "urn:iso:std:iso:20022:tech:xsd:pain.001.001.09";
    private static readonly DateTime Created = new(2026, 12, 23, 14, 5, 9);

    private static readonly BankOrder Order = new(7, "EF-20261223-K7P2QX", new BankOrderPayer("Logitera, UAB", "LT781000022202000300", ""),
    [
        new BankOrderLine("EF-20261223-K7P2QX-12", "Paulius Jankauskas", "LT12 1000 0111 0100 1000", 1234.5m, "Išlaida nr. 12"),
        new BankOrderLine("EF-20261223-K7P2QX-13", "Eglė Žukauskienė", "LT781000022202000300", 0.05m, "Išlaida nr. 13"),
    ]);

    private static XDocument Write(BankOrder order, string company = "Logitera, UAB", string bic = "")
    {
        var bytes = new SepaPaymentFile().Write(order with { Payer = new BankOrderPayer(company, "LT781000022202000300", bic) }, Created);
        return XDocument.Load(new MemoryStream(bytes));
    }

    private static string Value(XContainer xml, string element) => xml.Descendants(Ns + element).First().Value;

    [Theory]
    [InlineData("")]
    [InlineData("CBVILT2X")]
    public void File_FitsTheOfficialSchema(string bic)
    {
        var schemas = new XmlSchemaSet();
        using var schema = typeof(SepaPaymentFileTests).Assembly.GetManifestResourceStream("pain.001.001.09.xsd")!;
        schemas.Add(Ns.NamespaceName, XmlReader.Create(schema));
        var problems = new List<string>();

        Write(Order, bic: bic).Validate(schemas, (_, e) => problems.Add(e.Message));

        Assert.Empty(problems);
    }

    [Fact]
    public void Totals_MatchTheTransfers() // the bank refuses the whole file if they do not
    {
        var xml = Write(Order);

        Assert.All(xml.Descendants(Ns + "NbOfTxs"), e => Assert.Equal("2", e.Value));
        Assert.All(xml.Descendants(Ns + "CtrlSum"), e => Assert.Equal("1234.55", e.Value));
        Assert.Equal(["1234.50", "0.05"], xml.Descendants(Ns + "InstdAmt").Select(e => e.Value));
        Assert.Equal("LT121000011101001000", xml.Descendants(Ns + "CdtrAcct").First().Value); // without spaces
    }

    [Fact]
    public void NumberOfTheOrder_IsTheNumberOfTheFile() // so the bank refuses the same file the second time
    {
        var xml = Write(Order);

        Assert.Equal(Order.Number, Value(xml, "MsgId"));
        Assert.Equal(Order.Number, Value(xml, "PmtInfId"));
        Assert.Equal("2026-12-23T14:05:09", Value(xml, "CreDtTm"));
    }

    [Theory]
    [InlineData("Eglė Žukauskienė", "Eglė Žukauskienė")] // Lithuanian letters are passed on
    [InlineData("José Müller & Söhne", "Jose Muller Sohne")]
    [InlineData("Ivan <script> „Kava“ 🙂", "Ivan script Kava")]
    [InlineData("Half an emoji \ud83d here", "Half an emoji here")]
    public void Names_KeepOnlyLettersEveryBankKnows(string name, string expected) =>
        Assert.Equal(expected, Value(Write(Order with { Lines = [Order.Lines[0] with { Name = name }] }).Descendants(Ns + "Cdtr").First(), "Nm"));

    [Fact]
    public void LongTexts_AreCutToWhatTheBankAccepts()
    {
        var xml = Write(Order with { Lines = [Order.Lines[0] with { Purpose = new string('a', 200) }] }, company: new string('B', 90));

        Assert.Equal(140, Value(xml, "Ustrd").Length);
        Assert.Equal(70, Value(xml, "Nm").Length);
    }
}
