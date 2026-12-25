using SkiaSharp;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>Fonts and textures embedded in the assembly (sources and licences: Assets/LICENSES.txt).</summary>
internal static class SampleAssets
{
    public static Stream Open(string name) =>
        typeof(SampleAssets).Assembly.GetManifestResourceStream($"ExpenseFlow.Seed.Documents.{name}")
        ?? throw new InvalidOperationException($"Embedded file {name} is missing.");

    public static SKTypeface Font(string name)
    {
        using var stream = Open(name);
        return SKTypeface.FromStream(stream);
    }

    public static SKBitmap Image(string name)
    {
        using var stream = Open(name);
        return SKBitmap.Decode(stream);
    }

    public static string Text(string name)
    {
        using var reader = new StreamReader(Open(name));
        return reader.ReadToEnd();
    }

    public static string[] Lines(string name) => Text(name).Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    public static string LogoFont(SampleLogo logo) => logo switch
    {
        SampleLogo.Wide => "logo-wide.ttf",
        SampleLogo.Script => "logo-script.ttf",
        _ => "logo-condensed.ttf",
    };
}
