namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// The shape of a receipt that has been folded and carried in a pocket. Coordinates (u, v) are printer dots on the flat paper.
/// </summary>
internal sealed class CrumpledSheet
{
    private const int ReliefSize = 1024;

    private readonly record struct Fold(float Position, float Strength, float Tilt);

    private readonly float[] _reliefX;
    private readonly float[] _reliefY;
    private readonly int _width;
    private readonly int _height;
    private readonly Fold[] _folds;
    private readonly float _lengthwiseFold; // negative – the receipt was not folded lengthwise
    private readonly float _crumple;
    private readonly float _offsetX;
    private readonly float _offsetY;
    private readonly float _waveA;
    private readonly float _waveB;
    private readonly float _phaseA;
    private readonly float _phaseB;
    private readonly float _phaseC;

    /// <param name="relief">Slopes of a scanned sheet of crumpled paper, see <see cref="LoadRelief"/>.</param>
    public CrumpledSheet(int width, int height, (float[] X, float[] Y) relief, Random random)
    {
        (_reliefX, _reliefY) = relief;
        _width = width;
        _height = height;
        _crumple = random.Between(1.7f, 2.8f);
        _offsetX = random.Between(0, ReliefSize);
        _offsetY = random.Between(0, ReliefSize);
        _folds = Enumerable.Range(0, random.Next(1, 4))
            .Select(_ => new Fold(
                random.Between(0.15f, 0.88f) * height,
                random.Between(0.6f, 1.2f) * (random.Next(2) == 0 ? -1 : 1),
                random.Between(-0.03f, 0.03f)))
            .ToArray();
        _lengthwiseFold = random.Next(3) == 0 ? random.Between(0.35f, 0.65f) * width : -1;
        _waveA = random.Between(3f, 7f);
        _waveB = random.Between(2f, 4.5f);
        _phaseA = random.Between(0, 6);
        _phaseB = random.Between(0, 6);
        _phaseC = random.Between(0, 6);
    }

    /// <summary>Reads the normal map once; it is shared by all photos.</summary>
    public static (float[] X, float[] Y) LoadRelief()
    {
        using var image = SampleAssets.Image("paper-normal.jpg");
        var pixels = image.Pixels;
        return (Array.ConvertAll(pixels, p => p.Red / 127.5f - 1), Array.ConvertAll(pixels, p => 1 - p.Green / 127.5f));
    }

    /// <summary>Waves in the plane of the table, so that edges and lines of text are not straight as a ruler.</summary>
    public (float U, float V) Bend(float u, float v)
    {
        u += _waveA * MathF.Sin(v / 190 + _phaseA) + _waveB * MathF.Sin(v / 71 + _phaseB);
        v += _waveB * MathF.Sin(u / 160 + _phaseC) + _waveA * 0.6f * MathF.Sin(v / 140 + _phaseB);
        foreach (var fold in _folds)
        {
            var distance = MathF.Abs(v - fold.Position);
            if (distance < 60)
            {
                u += 2.4f * (1 - distance / 60);
            }
        }

        return (u, v);
    }

    /// <summary>1 on the paper, 0 outside, in between on the edge. The ends have small teeth from the printer's cutter.</summary>
    public float Coverage(float u, float v, float pixelsPerDot)
    {
        var tooth = 5f * MathF.Abs(u / 9 - MathF.Floor(u / 9) - 0.5f);
        var inside = MathF.Min(MathF.Min(u, _width - u), MathF.Min(v, _height - v) - 3 - tooth);
        return Math.Clamp(inside * pixelsPerDot + 0.5f, 0, 1);
    }

    /// <summary>How much the surface leans at this point: small wrinkles, folds and the curl of paper from a roll.</summary>
    public (float X, float Y) Slope(float u, float v)
    {
        var column = (int)(u * 1.05f + _offsetX) & (ReliefSize - 1);
        var row = (int)(v * 1.05f + _offsetY) & (ReliefSize - 1);
        var x = _reliefX[row * ReliefSize + column] * _crumple;
        var y = _reliefY[row * ReliefSize + column] * _crumple;

        foreach (var fold in _folds)
        {
            var offset = v - fold.Position - fold.Tilt * (u - _width / 2f);
            y += fold.Strength * (0.20f * Falloff(offset, 150) + 0.45f * Crease(offset, 2.6f));
        }

        if (_lengthwiseFold > 0)
        {
            var offset = u - _lengthwiseFold;
            x += 0.16f * Falloff(offset, 120) + 0.35f * Crease(offset, 2.4f);
        }

        x += 0.10f * MathF.Sin((u / _width - 0.5f) * 3);
        return (x, y);
    }

    // The two sides of a fold lean in opposite directions and flatten out further away
    private static float Falloff(float offset, float reach) => MathF.Sign(offset) * MathF.Exp(-MathF.Abs(offset) / reach);

    private static float Crease(float offset, float width) => MathF.Max(0, 1 - MathF.Abs(offset) / width);
}
