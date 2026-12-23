using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Unicode;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// A sentence whose language is chosen when it is read, not when it is written. An audit entry made in Lithuanian
/// must be readable in English, so the English sentence and its values are kept apart.
/// </summary>
public sealed record LocalizedText(string English, params object[] Args)
{
    // Lithuanian letters are stored as they are: as \u0105 they would take six times more space in the column
    private static readonly JsonSerializerOptions Json = new() { Encoder = JavaScriptEncoder.Create(UnicodeRanges.All) };

    /// <summary>Lets a rule be written as an ordinary sentence: new ConflictException("This record already exists.").</summary>
    public static implicit operator LocalizedText(string english) => new(english);

    public override string ToString() => Args.Length == 0 ? Texts.Get(English) : Texts.Get(English, Args);

    /// <summary>Several short sentences in one entry: "Amount: €12.40 → €14.20, Project: A → B".</summary>
    public static LocalizedText? List(IReadOnlyCollection<LocalizedText> parts) => parts.Count == 0 ? null : new("{0}", parts);

    /// <summary>Values for storage: an amount stays a number, everything else becomes text (a status – its name).</summary>
    public string? ArgsAsJson() => Args.Length == 0 ? null : JsonSerializer.Serialize(Array.ConvertAll(Args, Stored), Json);

    /// <summary>The stored sentence in the reader's language. Entries from before version 3.0 have no values and are shown as written.</summary>
    public static string? Read(string? english, string? argsAsJson)
    {
        if (english is null || argsAsJson is null)
        {
            return english is null ? null : Texts.Get(english);
        }

        var args = JsonSerializer.Deserialize<JsonElement[]>(argsAsJson) ?? [];
        return Texts.Get(english, Array.ConvertAll(args, Show));
    }

    private static object? Stored(object value) => value switch
    {
        decimal or IEnumerable<string> => value,
        LocalizedText text => new Dictionary<string, object?> { ["t"] = text.English, ["a"] = Array.ConvertAll(text.Args, Stored) },
        IEnumerable<LocalizedText> list => list.Select(Stored).ToList(),
        DateOnly date => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        _ => Convert.ToString(value, CultureInfo.InvariantCulture),
    };

    private static object Show(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.Number => value.GetDecimal(),
        JsonValueKind.Array => value.EnumerateArray().Select(v => Convert.ToString(Show(v), CultureInfo.InvariantCulture) ?? string.Empty).ToList(),
        JsonValueKind.Object => Read(value.GetProperty("t").GetString(), value.GetProperty("a").GetRawText()) ?? string.Empty,
        _ => Texts.Get(value.GetString() ?? string.Empty), // names of statuses and roles are translated, numbers of documents stay
    };
}
