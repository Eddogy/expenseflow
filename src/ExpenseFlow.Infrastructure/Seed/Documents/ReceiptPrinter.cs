using System.Globalization;
using SkiaSharp;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// Prints a sale the way a thermal till printer does: 80 mm paper, 48 characters per line, black dots only.
/// The layout follows a Lithuanian fiscal receipt: seller, lines, VAT table, amount to pay, card slip, check block with a QR code.
/// </summary>
internal sealed class ReceiptPrinter
{
    private const int PaperWidth = 640; // 80 mm at 8 dots per millimetre
    private const int Margin = 32;
    private const int Columns = 48;
    private const int LineHeight = 26;
    private const float CellWidth = (PaperWidth - 2 * Margin) / (float)Columns;

    private static readonly CultureInfo Lt = CultureInfo.GetCultureInfo("lt-LT");
    private static readonly string[] Staff = ["Rasa", "Jolanta", "Tomas", "Dovilė", "Aušra", "Karolis", "Inga", "Mindaugas"];

    private readonly SKTypeface _text = SampleAssets.Font("print.ttf");
    private readonly Dictionary<SampleLogo, SKTypeface> _logos =
        Enum.GetValues<SampleLogo>().ToDictionary(logo => logo, logo => SampleAssets.Font(SampleAssets.LogoFont(logo)));
    private readonly string[] _qr = SampleAssets.Lines("qr.txt");

    private enum RowKind { Text, Centered, Big, Rule, Logo, QrCode, Gap }

    private sealed record Row(RowKind Kind, string Text = "", string Right = "");

    public SKBitmap Print(SampleSale sale, int seed)
    {
        var rows = Layout(sale, new Random(seed));
        var bitmap = new SKBitmap(PaperWidth, 84 + rows.Sum(HeightOf), SKColorType.Bgra8888, SKAlphaType.Opaque);
        using var canvas = new SKCanvas(bitmap);
        canvas.Clear(SKColors.White);

        // No antialiasing: a print head either burns a dot or it does not
        using var ink = new SKPaint { Color = SKColors.Black, IsAntialias = false };
        using var font = new SKFont(_text, 25) { Edging = SKFontEdging.Alias, Hinting = SKFontHinting.Full };

        var y = 40f;
        var stampY = 0f;
        foreach (var row in rows)
        {
            switch (row.Kind)
            {
                case RowKind.Text:
                    DrawCells(canvas, row.Text + row.Right.PadLeft(Math.Max(1, Columns - row.Text.Length)), Margin, y + 20, font, ink);
                    break;
                case RowKind.Centered:
                    DrawCells(canvas, row.Text, Margin + (Columns - row.Text.Length) / 2 * CellWidth, y + 20, font, ink);
                    break;
                case RowKind.Big:
                    DrawBig(canvas, row, y, font, ink);
                    stampY = y + 158; // over the card slip: the amounts and the QR code stay readable
                    break;
                case RowKind.Rule:
                    for (var x = Margin; x < PaperWidth - Margin; x += 12)
                    {
                        canvas.DrawRect(x, y + 8, 8, 2, ink);
                    }

                    break;
                case RowKind.Logo:
                    DrawLogo(canvas, sale.Seller.Brand, sale.Logo, y, ink);
                    break;
                case RowKind.QrCode:
                    DrawQrCode(canvas, y, ink);
                    break;
            }

            y += HeightOf(row);
        }

        RubberStamp.Draw(canvas, PaperWidth / 2f, stampY, new Random(seed));
        return bitmap;
    }

    private static List<Row> Layout(SampleSale sale, Random random)
    {
        var rows = new List<Row>();
        void Text(string left, string right = "") => rows.Add(new Row(RowKind.Text, left, right));
        void Centered(string text) => rows.Add(new Row(RowKind.Centered, text));
        void Rule() => rows.Add(new Row(RowKind.Rule));

        rows.Add(new Row(RowKind.Logo));
        Centered(sale.Seller.Name);
        Centered(sale.Seller.Address);
        Centered($"Įmonės kodas {sale.Seller.CompanyCode}");
        Centered($"PVM mokėtojo kodas {sale.Seller.VatCode}");
        rows.Add(new Row(RowKind.Gap));

        var staff = Staff[random.Next(Staff.Length)];
        Text("FISKALINIS KVITAS", $"Kvito Nr. {sale.Number}");
        Text($"Kasa Nr. {random.Next(1, 7)}", sale.SoldAt.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture));
        if (sale.Logo == SampleLogo.Script)
        {
            Text($"Stalas {random.Next(1, 19)}", $"Padavėjas: {staff}");
        }
        else
        {
            Text($"Kasininkas: {staff}");
        }

        if (sale.BuyerNamed)
        {
            Text($"Pirkėjas: {sale.Buyer.Name}");
            Text($"Pirkėjo PVM kodas: {sale.Buyer.VatCode}");
        }

        Rule();
        var vatGroup = sale.VatRate switch { 21 => "A", 12 => "B", 5 => "C", _ => "D" };
        foreach (var line in sale.Lines)
        {
            var total = $"{Money(line.Total)} {vatGroup}";
            if (line.Quantity == 1 && line.Unit is null)
            {
                Text(line.Name, total);
                continue;
            }

            Text(line.Name);
            Text(line.Unit is { } unit
                ? $"  {line.Quantity.ToString("0.00", Lt)} {unit} x {line.Price.ToString("0.000", Lt)}"
                : $"  {line.Quantity:0} x {Money(line.Price)}", total);
        }

        Rule();
        Text($"{"PVM",-12}{"Be PVM",12}{"PVM",12}{"Su PVM",12}");
        Text($"{$"{vatGroup}={sale.VatRate},00%",-12}{Money(sale.Net),12}{Money(sale.Vat),12}{Money(sale.Total),12}");
        Rule();
        Text("Kvito suma", Money(sale.Total));
        rows.Add(new Row(RowKind.Big, "Mokėtina suma", Money(sale.Total)));
        Text("Mokėta negrynaisiais", Money(sale.Total));
        Rule();
        Centered("MOKĖJIMAS KORTELE");
        Text("Terminalo ID", $"P{random.Next(1_000_000, 9_999_999)}");
        Text("Kortelė", $"**** **** **** {random.Next(1000, 9999)}");
        Text("Autorizacijos kodas", $"{random.Next(100_000, 999_999)}");
        Rule();
        Centered(sale.Logo switch
        {
            SampleLogo.Wide => "Gero kelio!",
            SampleLogo.Script => "Ačiū, kad apsilankėte",
            SampleLogo.Box => "Ačiū, kad pirkote",
            _ => "Geros kelionės!",
        });
        rows.Add(new Row(RowKind.Gap));

        // The check block comes last: with it a buyer can check the receipt on the website of the tax inspectorate
        Text($"CR-{random.Next(10_000, 99_999):000000000}", sale.SoldAt.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture));
        Centered("--------- Informacija kvito patikrinimui -------");
        Text($"Dokumento numeris: {sale.Number}");
        Text($"Saugos modulio numeris: SM-{random.Next(10_000, 99_999):000000000}");
        Text($"Kvito parašas: {Code()}");
        Text($"Kvito kodas: {Code()}");
        rows.Add(new Row(RowKind.QrCode));
        return rows;

        string Code() => string.Join('-', Enumerable.Range(0, 4).Select(_ => $"{random.Next(0x1000, 0xFFFF):X4}"));
    }

    private static int HeightOf(Row row) => row.Kind switch
    {
        RowKind.Big => 62,
        RowKind.Rule => 18,
        RowKind.Logo => 112,
        RowKind.QrCode => 175,
        RowKind.Gap => 12,
        _ => LineHeight,
    };

    /// <summary>Every character sits in its own cell, as on a real till printer.</summary>
    private static void DrawCells(SKCanvas canvas, string text, float x, float y, SKFont font, SKPaint ink)
    {
        for (var i = 0; i < text.Length; i++)
        {
            if (text[i] != ' ')
            {
                canvas.DrawText(text[i].ToString(), x + i * CellWidth, y, SKTextAlign.Left, font, ink);
            }
        }
    }

    private static void DrawBig(SKCanvas canvas, Row row, float y, SKFont font, SKPaint ink)
    {
        const float scaleX = 1.7f;
        canvas.Save();
        canvas.Translate(Margin, y + 44);
        canvas.Scale(scaleX, 2f);
        DrawCells(canvas, row.Text, 0, 0, font, ink);
        DrawCells(canvas, row.Right, (PaperWidth - 2 * Margin) / scaleX - row.Right.Length * CellWidth, 0, font, ink);
        canvas.Restore();
    }

    private void DrawLogo(SKCanvas canvas, string brand, SampleLogo logo, float y, SKPaint ink)
    {
        const float maxWidth = 500f;
        var text = logo == SampleLogo.Script ? brand : brand.ToUpper(Lt);
        using var font = new SKFont(_logos[logo], 64) { Edging = SKFontEdging.Alias };
        var width = font.MeasureText(text);
        if (width > maxWidth)
        {
            font.Size *= maxWidth / width;
            width = maxWidth;
        }

        var baseline = y + 42 + font.Size * (logo == SampleLogo.Script ? 0.28f : 0.36f);
        if (logo == SampleLogo.Box)
        {
            canvas.DrawRect((PaperWidth - width) / 2 - 20, y, width + 40, 84, ink);
            using var paper = new SKPaint { Color = SKColors.White, IsAntialias = false };
            canvas.DrawText(text, PaperWidth / 2f, baseline, SKTextAlign.Center, font, paper);
            return;
        }

        canvas.DrawText(text, PaperWidth / 2f, baseline, SKTextAlign.Center, font, ink);
    }

    private void DrawQrCode(SKCanvas canvas, float y, SKPaint ink)
    {
        const int dot = 5;
        var left = (PaperWidth - _qr.Length * dot) / 2;
        for (var row = 0; row < _qr.Length; row++)
        {
            for (var column = 0; column < _qr[row].Length; column++)
            {
                if (_qr[row][column] == '#')
                {
                    canvas.DrawRect(left + column * dot, y + 14 + row * dot, dot, dot, ink);
                }
            }
        }
    }

    private static string Money(decimal value) => value.ToString("N2", Lt);
}
