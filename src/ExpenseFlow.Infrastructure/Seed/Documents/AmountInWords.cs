namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>An amount in Lithuanian words, as it stands on many invoices: "Šimtas vienas euras, 5 ct".</summary>
public static class AmountInWords
{
    private static readonly string[] Ones =
    [
        "", "vienas", "du", "trys", "keturi", "penki", "šeši", "septyni", "aštuoni", "devyni", "dešimt", "vienuolika", "dvylika", "trylika",
        "keturiolika", "penkiolika", "šešiolika", "septyniolika", "aštuoniolika", "devyniolika",
    ];

    private static readonly string[] Tens =
        ["", "", "dvidešimt", "trisdešimt", "keturiasdešimt", "penkiasdešimt", "šešiasdešimt", "septyniasdešimt", "aštuoniasdešimt", "devyniasdešimt"];

    /// <param name="amount">From 0 to 999 999,99 euros.</param>
    public static string Lithuanian(decimal amount)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(amount);
        ArgumentOutOfRangeException.ThrowIfGreaterThanOrEqual(amount, 1_000_000m);
        var euros = (int)amount;
        var words = euros == 0 ? "nulis eurų" : $"{Words(euros)} {Ending(euros, "euras", "eurai", "eurų")}";
        return $"{char.ToUpperInvariant(words[0])}{words[1..]}, {(int)((amount - euros) * 100)} ct";
    }

    private static string Words(int number)
    {
        var parts = new List<string>();
        if (number >= 1000)
        {
            // Nobody says "one" before a single thousand or hundred
            var thousands = number / 1000;
            parts.Add(thousands == 1 ? "" : Words(thousands));
            parts.Add(Ending(thousands, "tūkstantis", "tūkstančiai", "tūkstančių"));
            number %= 1000;
        }

        if (number >= 100)
        {
            parts.Add(number / 100 == 1 ? "" : Ones[number / 100]);
            parts.Add(number / 100 == 1 ? "šimtas" : "šimtai");
            number %= 100;
        }

        parts.Add(number < 20 ? "" : Tens[number / 10]);
        parts.Add(number < 20 ? Ones[number] : Ones[number % 10]);
        return string.Join(' ', parts.Where(part => part.Length > 0));
    }

    /// <summary>1, 21, 31 take one ending, 2–9 another, and 10–20 and round tens the third.</summary>
    private static string Ending(int number, string one, string few, string many) =>
        number % 10 == 0 || number % 100 is > 10 and < 20 ? many : number % 10 == 1 ? one : few;
}
