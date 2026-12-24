using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Unit;

// Two languages on the server: nothing untranslated, nothing left over, and values written the way each language writes them.
public partial class TextsTests
{
    private static readonly string Source = SourceFolder();

    private static readonly Dictionary<string, string> Lithuanian =
        XDocument.Load(Path.Combine(Source, "ExpenseFlow.Application/Common/Texts.lt.resx")).Root!
            .Elements("data").ToDictionary(d => d.Attribute("name")!.Value, d => d.Element("value")!.Value);

    private static readonly string[] Code = Directory.EnumerateFiles(Source, "*.cs", SearchOption.AllDirectories)
        .Where(f => !f.Contains("Migrations") && !f.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}"))
        // Sample receipts and invoices are papers of Lithuanian shops, so they stay in Lithuanian in both languages
        .Where(f => !f.Contains(Path.Combine("Seed", "Documents")) && !f.Contains(Path.Combine("ExpenseFlow.Demo", "tools")))
        // The test bank and the test accounts are separate programs: their sentences are written in both languages side by side
        .Where(f => !f.Contains("ExpenseFlow.TestBank") && !f.Contains("ExpenseFlow.TestIdentity"))
        .Select(File.ReadAllText).ToArray();

    [Fact]
    public void EverySentenceInTheCode_IsTranslated()
    {
        var missing = Code.SelectMany(c => ShownSentence().Matches(c))
            .Select(m => Regex.Unescape(m.Groups["text"].Value))
            .Where(text => text.Any(char.IsLetter) && !Lithuanian.ContainsKey(text)).Distinct();

        Assert.Empty(missing);
    }

    [Fact]
    public void EveryTranslation_IsUsed()
    {
        var all = string.Join('\n', Code).Replace("\\\"", "\"", StringComparison.Ordinal);
        // Names of enum values and roles are plain words, so they are not written as texts
        var names = Enum.GetNames<ExpenseStatus>().Concat(Enum.GetNames<ExpenseCategory>()).Concat(Enum.GetNames<DocumentType>());

        Assert.Empty(Lithuanian.Keys.Where(k => !all.Contains($"\"{k}\"", StringComparison.Ordinal)).Except(names));
    }

    // .NET does not tell "Department" from "department" in a resource file and silently leaves one of them out
    [Fact]
    public void Translations_DifferByMoreThanACapitalLetter() =>
        Assert.Empty(Lithuanian.Keys.GroupBy(k => k, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1).Select(g => g.Key));

    [Fact]
    public void Translations_KeepTheSameValues() =>
        Assert.Empty(Lithuanian.Where(t => !Values(t.Key).SequenceEqual(Values(t.Value))).Select(t => t.Key));

    [Fact]
    public void Exception_IsReadInTheLanguageOfTheRequest()
    {
        var error = new BusinessRuleException(new("VAT must be between €0 and {0}.", 1234.5m));

        Assert.Equal("VAT must be between €0 and €1,234.50.", error.Message);
        Assert.Equal("PVM suma turi būti nuo 0 iki 1 234,50 €.", Plain(EnglishByDefault.InLithuanian(() => error.Message)));
    }

    // An audit entry is written once and read by people with different languages
    [Fact]
    public void StoredText_CanBeReadInBothLanguages()
    {
        var written = new LocalizedText("{0}, {1}, documents: {2}", ExpenseStatus.Paid, 12.4m, 2);
        string? Read() => LocalizedText.Read(written.English, written.ArgsAsJson());

        Assert.Equal("Paid, €12.40, documents: 2", Read());
        Assert.Equal("Apmokėta, 12,40 €, dokumentų: 2", Plain(EnglishByDefault.InLithuanian(Read)));
    }

    [Fact]
    public void StoredText_FromBeforeVersion3_IsShownAsWritten() =>
        Assert.Equal("Pateikta → Patvirtinta", LocalizedText.Read("Pateikta → Patvirtinta", null));

    private static string Plain(string? text) => (text ?? string.Empty).Replace('\u00A0', ' '); // no-break space between digits

    private static IEnumerable<string> Values(string text) => Regex.Matches(text, @"\{\d\}").Select(m => m.Value).Order();

    // Places where a sentence becomes visible to a person: exceptions, form messages, audit details and Texts.Get
    [GeneratedRegex("""(?:(?:BusinessRule|Conflict|NotFound|Forbidden|AuthenticationFailed)Exception\(\s*(?:new\()?|ErrorMessage = |Texts\.Get\(\s*|\b(?:Text|Line)\(|LocalizedText\(|\bnew\()"(?<text>(?:[^"\\]|\\.)+)"(?=[,)\]])""")]
    private static partial Regex ShownSentence();

    private static string SourceFolder([CallerFilePath] string file = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(file)!, "../../../src"));
}
