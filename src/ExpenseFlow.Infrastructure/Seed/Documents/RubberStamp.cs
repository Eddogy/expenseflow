using SkiaSharp;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// A red rubber stamp saying that the document is only a sample. Every generated document has it,
/// so none of them can be passed off as a real one. It says so in both languages of the product.
/// </summary>
internal static class RubberStamp
{
    public const string Text = "PAVYZDYS";
    public const string EnglishText = "SAMPLE";

    private static readonly SKColor Ink = new(205, 38, 50);
    private static readonly SKTypeface Font = SampleAssets.Font("logo-condensed.ttf");

    public static void Draw(SKCanvas canvas, float x, float y, Random random)
    {
        // Multiply: stamp ink does not cover the print underneath, it only darkens the paper
        using var multiply = new SKPaint { BlendMode = SKBlendMode.Multiply };
        canvas.SaveLayer(multiply);
        canvas.Clear(SKColors.White);
        canvas.Translate(x + random.Next(-40, 41), y);
        canvas.RotateDegrees(random.Next(-18, -8));

        using var ink = new SKPaint { Color = Ink, IsAntialias = true, Style = SKPaintStyle.Stroke, StrokeWidth = 7 };
        canvas.DrawRoundRect(-205, -76, 410, 152, 14, 14, ink);
        ink.StrokeWidth = 2.5f;
        canvas.DrawRoundRect(-193, -64, 386, 128, 8, 8, ink);

        ink.Style = SKPaintStyle.Fill;
        using var font = new SKFont(Font, 74);
        font.ScaleX = 350 / font.MeasureText(Text);
        canvas.DrawText(Text, 0, 8, SKTextAlign.Center, font, ink);
        using var smaller = new SKFont(Font, 42);
        smaller.ScaleX = 200 / smaller.MeasureText(EnglishText);
        canvas.DrawText(EnglishText, 0, 50, SKTextAlign.Center, smaller, ink);

        // Small dry spots, because a hand never presses a stamp evenly
        using var dry = new SKPaint { Color = SKColors.White.WithAlpha(150) };
        for (var i = 0; i < 1200; i++)
        {
            canvas.DrawCircle(random.Next(-210, 211), random.Next(-80, 81), random.NextSingle() * 2.2f, dry);
        }

        canvas.Restore();
    }
}
