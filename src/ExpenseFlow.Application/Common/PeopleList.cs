using System.Globalization;
using System.Text;

namespace ExpenseFlow.Application.Common;

public enum PersonColumn
{
    FirstName,
    LastName,
    FullName,
    Email,
    Phone,
    Position,
    Department,
    Iban,
    HireDate,
    Manager,
}

/// <summary>One line of the list. Number is what a person sees at the left of the line in Excel.</summary>
public sealed record PersonLine(int Number, IReadOnlyDictionary<PersonColumn, string> Values)
{
    public string this[PersonColumn column] => Values.GetValueOrDefault(column, string.Empty);
}

/// <summary>
/// Reads a list of people copied from Excel or saved as CSV. The columns are found by their names, in Lithuanian or English
/// and in any order, because every company already has such a list and nobody wants to rearrange it.
/// </summary>
public static class PeopleList
{
    // Letters and digits only: "El. paštas", "el.pastas" and "EL PAŠTAS" are the same column
    private static readonly Dictionary<string, PersonColumn> Names = new()
    {
        ["vardas"] = PersonColumn.FirstName,
        ["firstname"] = PersonColumn.FirstName,
        ["name"] = PersonColumn.FirstName,
        ["pavarde"] = PersonColumn.LastName,
        ["lastname"] = PersonColumn.LastName,
        ["surname"] = PersonColumn.LastName,
        ["vardasirpavarde"] = PersonColumn.FullName,
        ["vardaspavarde"] = PersonColumn.FullName,
        ["pavardevardas"] = PersonColumn.FullName,
        ["darbuotojas"] = PersonColumn.FullName,
        ["fullname"] = PersonColumn.FullName,
        ["nameandsurname"] = PersonColumn.FullName,
        ["employee"] = PersonColumn.FullName,
        ["elpastas"] = PersonColumn.Email,
        ["epastas"] = PersonColumn.Email,
        ["elektroninispastas"] = PersonColumn.Email,
        ["email"] = PersonColumn.Email,
        ["emailaddress"] = PersonColumn.Email,
        ["telefonas"] = PersonColumn.Phone,
        ["telefononr"] = PersonColumn.Phone,
        ["tel"] = PersonColumn.Phone,
        ["telnr"] = PersonColumn.Phone,
        ["phone"] = PersonColumn.Phone,
        ["phonenumber"] = PersonColumn.Phone,
        ["pareigos"] = PersonColumn.Position,
        ["position"] = PersonColumn.Position,
        ["jobtitle"] = PersonColumn.Position,
        ["title"] = PersonColumn.Position,
        ["skyrius"] = PersonColumn.Department,
        ["padalinys"] = PersonColumn.Department,
        ["department"] = PersonColumn.Department,
        ["iban"] = PersonColumn.Iban,
        ["saskaita"] = PersonColumn.Iban,
        ["saskaitosnr"] = PersonColumn.Iban,
        ["bankosaskaita"] = PersonColumn.Iban,
        ["bankaccount"] = PersonColumn.Iban,
        ["dirbanuo"] = PersonColumn.HireDate,
        ["idarbinimodata"] = PersonColumn.HireDate,
        ["priemimodata"] = PersonColumn.HireDate,
        ["hired"] = PersonColumn.HireDate,
        ["hiredate"] = PersonColumn.HireDate,
        ["startdate"] = PersonColumn.HireDate,
        ["vadovas"] = PersonColumn.Manager,
        ["tiesioginisvadovas"] = PersonColumn.Manager,
        ["vadovoelpastas"] = PersonColumn.Manager,
        ["manager"] = PersonColumn.Manager,
        ["manageremail"] = PersonColumn.Manager,
    };

    /// <summary>The lines under the headings; empty ones are left out. Columns with unknown names are ignored.</summary>
    public static (IReadOnlySet<PersonColumn> Columns, IReadOnlyList<PersonLine> Lines) Read(string text)
    {
        var rows = Split(text.TrimStart('\uFEFF')); // Excel puts an invisible mark at the start of a CSV file
        var head = rows.FindIndex(r => r.Any(c => c.Length > 0));
        if (head < 0)
        {
            return (new HashSet<PersonColumn>(), []);
        }

        var columns = rows[head].Select(name => Names.TryGetValue(Fold(name), out var column) ? column : (PersonColumn?)null).ToList();
        var lines = new List<PersonLine>();
        for (var i = head + 1; i < rows.Count; i++)
        {
            var values = new Dictionary<PersonColumn, string>();
            for (var c = 0; c < Math.Min(columns.Count, rows[i].Count); c++)
            {
                if (columns[c] is { } column && rows[i][c].Length > 0)
                {
                    values.TryAdd(column, rows[i][c]);
                }
            }

            if (values.Count > 0)
            {
                lines.Add(new PersonLine(i + 1, values));
            }
        }

        return (columns.OfType<PersonColumn>().ToHashSet(), lines);
    }

    /// <summary>For comparing names and headings: without accents, capitals, spaces and dots.</summary>
    public static string Fold(string text) => string.Concat(text.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark && char.IsLetterOrDigit(c))
        .Select(char.ToLowerInvariant));

    /// <summary>"8 612 34567", "0 612 34567" and "+370 (612) 34567" are the same number.</summary>
    public static string Phone(string text)
    {
        var digits = string.Concat(text.Where(char.IsAsciiDigit));
        return digits switch
        {
            { Length: 11 } when digits.StartsWith("370", StringComparison.Ordinal) => "+" + digits,
            { Length: 9 } when digits[0] is '8' or '0' => "+370" + digits[1..],
            _ => text.Trim(),
        };
    }

    /// <summary>The year first, as in Lithuania: 2024-03-01, 2024.03.01 or 2024/03/01. In 01.03.2024 nobody knows which one is the month.</summary>
    public static DateOnly? Date(string text) =>
        DateOnly.TryParseExact(text.TrimEnd('.').Replace('.', '-').Replace('/', '-'), ["yyyy-MM-dd", "yyyy-M-d"], CultureInfo.InvariantCulture,
            DateTimeStyles.None, out var date) ? date : null;

    private static List<List<string>> Split(string text)
    {
        var separator = SeparatorOf(text);
        var rows = new List<List<string>>();
        var row = new List<string>();
        var cell = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (quoted)
            {
                if (c != '"')
                {
                    cell.Append(c is '\r' or '\n' ? ' ' : c); // a line break inside a cell of Excel
                }
                else if (i + 1 < text.Length && text[i + 1] == '"')
                {
                    cell.Append('"');
                    i++;
                }
                else
                {
                    quoted = false;
                }
            }
            else if (c == '"' && string.IsNullOrWhiteSpace(cell.ToString()))
            {
                cell.Clear();
                quoted = true;
            }
            else if (c == separator)
            {
                EndCell();
            }
            else if (c == '\n')
            {
                EndCell();
                rows.Add(row);
                row = [];
            }
            else if (c != '\r')
            {
                cell.Append(c);
            }
        }

        EndCell();
        rows.Add(row);
        return rows;

        void EndCell()
        {
            row.Add(cell.ToString().Trim());
            cell.Clear();
        }
    }

    /// <summary>A tab after copying from Excel, a semicolon in a Lithuanian CSV and a comma in an English one.</summary>
    private static char SeparatorOf(string text)
    {
        var firstLine = text.TrimStart().Split('\n', 2)[0];
        return new[] { '\t', ';', ',' }.MaxBy(s => firstLine.Count(c => c == s));
    }
}
