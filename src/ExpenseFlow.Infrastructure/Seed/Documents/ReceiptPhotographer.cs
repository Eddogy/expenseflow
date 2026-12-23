using SkiaSharp;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// Turns a flat print into a picture that looks taken with a phone: crumpled paper on a wooden table, one lamp, soft shadows,
/// a slightly tilted camera, lens softness and sensor noise. The same seed always gives the same picture.
/// </summary>
/// <remarks>
/// Works backwards, like a ray tracer: for every pixel of the photo it asks which point of the paper is seen there.
/// Light is added up in linear space and converted to sRGB only at the end, otherwise shadows look dirty.
/// </remarks>
internal sealed class ReceiptPhotographer
{
    private const int Width = 1200;
    private const int Height = 1600;
    private const int TableSize = 1024;
    private const int ShadowStep = 4; // shadows are blurry, a quarter of the resolution is enough

    // Slow power functions are calculated once
    private static readonly float[] ToLinear = [.. Enumerable.Range(0, 256).Select(i => MathF.Pow(i / 255f, 2.2f))];
    private static readonly float[] ToSrgb = [.. Enumerable.Range(0, 4097).Select(i => MathF.Pow(i / 4096f, 1 / 2.2f) * 255)];

    private readonly (float[] X, float[] Y) _relief = CrumpledSheet.LoadRelief();
    private readonly SKColor[][] _tables = [.. Enumerable.Range(1, 4).Select(LoadTable)];

    public byte[] Photograph(SKBitmap print, int seed)
    {
        var random = new Random(seed);
        var sheet = new CrumpledSheet(print.Width, print.Height, _relief, random);
        var camera = new Camera(print, random);
        var light = new Light(random);
        var table = new Table(_tables[random.Next(_tables.Length)], random);
        var shadow = new Shadow(sheet, camera);
        var ink = print.Pixels;

        var picture = new Rgb[Width * Height];
        Parallel.For(0, Height, y =>
        {
            for (var x = 0; x < Width; x++)
            {
                var (u, v) = camera.ToPaper(x, y, sheet);
                var coverage = sheet.Coverage(u, v, camera.Scale);
                var color = default(Rgb);
                if (coverage < 1)
                {
                    color = table.At(x, y) * (0.92f * shadow.At(x, y) * (1 - coverage));
                }

                if (coverage > 0)
                {
                    var paper = PaperColor(ink, print.Width, print.Height, u, v);
                    color += paper * (light.OnSlope(sheet.Slope(u, v)) * coverage);
                }

                picture[y * Width + x] = light.Tint(color * light.At(x, y));
            }
        });

        return Develop(picture, seed);
    }

    /// <summary>Thermal paper is not pure white and its print is dark grey, not black.</summary>
    private static Rgb PaperColor(SKColor[] ink, int width, int height, float u, float v)
    {
        u = Math.Clamp(u, 0, width - 1.01f);
        v = Math.Clamp(v, 0, height - 1.01f);
        var i = (int)v * width + (int)u;
        var c = Mix(ink[i], ink[i + 1], ink[i + width], ink[i + width + 1], u - (int)u, v - (int)v);
        return new Rgb(0.051f + 0.777f * c.R / 255, 0.053f + 0.775f * c.G / 255, 0.069f + 0.745f * c.B / 255);
    }

    /// <summary>Lens softness, sensor noise and JPEG, as in any phone photo.</summary>
    private static byte[] Develop(Rgb[] picture, int seed)
    {
        var pixels = new SKColor[picture.Length];
        Parallel.For(0, Height, y =>
        {
            var noise = new Random(seed * 397 ^ y);
            var above = Math.Max(y - 1, 0) * Width;
            var here = y * Width;
            var below = Math.Min(y + 1, Height - 1) * Width;
            for (var x = 0; x < Width; x++)
            {
                var left = Math.Max(x - 1, 0);
                var right = Math.Min(x + 1, Width - 1);
                var soft = (picture[above + left] + picture[above + right] + picture[below + left] + picture[below + right]
                    + (picture[above + x] + picture[below + x] + picture[here + left] + picture[here + right]) * 2
                    + picture[here + x] * 4) * (1 / 16f);
                var grain = (noise.NextSingle() + noise.NextSingle() - 1) * 6;
                pixels[here + x] = new SKColor(Expose(soft.R, grain), Expose(soft.G, grain), Expose(soft.B, grain));
            }
        });

        using var photo = new SKBitmap(Width, Height, SKColorType.Bgra8888, SKAlphaType.Opaque) { Pixels = pixels };
        using var jpeg = photo.Encode(SKEncodedImageFormat.Jpeg, 84);
        return jpeg.ToArray();
    }

    private static byte Expose(float light, float grain) =>
        (byte)Math.Clamp(ToSrgb[(int)(Math.Clamp(light, 0, 1) * 4096)] + grain, 0, 255);

    private static SKColor[] LoadTable(int number)
    {
        using var image = SampleAssets.Image($"table-{number}.jpg");
        return image.Pixels;
    }

    private static Rgb Mix(SKColor a, SKColor b, SKColor c, SKColor d, float x, float y)
    {
        float Channel(byte p, byte q, byte r, byte s) => (p * (1 - x) + q * x) * (1 - y) + (r * (1 - x) + s * x) * y;
        return new Rgb(Channel(a.Red, b.Red, c.Red, d.Red), Channel(a.Green, b.Green, c.Green, d.Green), Channel(a.Blue, b.Blue, c.Blue, d.Blue));
    }

    private readonly record struct Rgb(float R, float G, float B)
    {
        public static Rgb operator +(Rgb a, Rgb b) => new(a.R + b.R, a.G + b.G, a.B + b.B);
        public static Rgb operator *(Rgb a, float k) => new(a.R * k, a.G * k, a.B * k);
    }

    /// <summary>Held by hand: the receipt is a little rotated, off centre and seen at an angle.</summary>
    private sealed class Camera(SKBitmap print, Random random)
    {
        private readonly (float Sin, float Cos) _turn = MathF.SinCos(random.Between(-5, 5) * MathF.PI / 180);
        private readonly float _centerX = Width / 2f + random.Between(-40, 40);
        private readonly float _centerY = Height / 2f + random.Between(-25, 25);
        private readonly float _leanX = random.Between(-0.00006f, 0.00006f);
        private readonly float _leanY = random.Between(0.00003f, 0.00011f);
        private readonly float _halfWidth = print.Width / 2f;
        private readonly float _halfHeight = print.Height / 2f;

        /// <summary>Photo pixels per printer dot. Long receipts are photographed from further away.</summary>
        public float Scale { get; } = MathF.Min(1.35f, Height * 0.93f / print.Height);

        public (float U, float V) ToPaper(float x, float y, CrumpledSheet sheet)
        {
            x -= _centerX;
            y -= _centerY;
            var depth = (1 + _leanX * x + _leanY * y) * Scale;
            x /= depth;
            y /= depth;
            return sheet.Bend(_turn.Cos * x + _turn.Sin * y + _halfWidth, _turn.Cos * y - _turn.Sin * x + _halfHeight);
        }
    }

    /// <summary>One lamp up on the left, the photographer's own shadow in a bottom corner and darker photo corners.</summary>
    private sealed class Light
    {
        private readonly float _x;
        private readonly float _y;
        private readonly float _z;
        private readonly float _handX;
        private readonly float _handY;
        private readonly float _warmth;

        public Light(Random random)
        {
            var (x, y, z) = (random.Between(-0.75f, -0.45f), random.Between(-0.7f, -0.4f), 0.62f);
            var length = MathF.Sqrt(x * x + y * y + z * z);
            (_x, _y, _z) = (x / length, y / length, z / length);
            _handX = random.Next(2) == 0 ? random.Between(-200, 100) : random.Between(1100, 1400);
            _handY = random.Between(1300, 1800);
            _warmth = random.Between(0.88f, 0.93f);
        }

        /// <summary>Brightness of a leaning surface; 1 is paper lying flat. Part of the light comes from the whole room.</summary>
        public float OnSlope((float X, float Y) slope)
        {
            var facing = (slope.X * _x + slope.Y * _y + _z) / (_z * MathF.Sqrt(slope.X * slope.X + slope.Y * slope.Y + 1));
            return 0.30f + 0.70f * Math.Clamp(facing, 0.05f, 1.35f);
        }

        public float At(float x, float y)
        {
            var lamp = 1.10f - 0.40f * Square(x / Width - 0.32f, y / Height - 0.24f);
            var hand = 1 - 0.30f * MathF.Exp(-Square((x - _handX) / 520, (y - _handY) / 520));
            var corners = 1 - 0.56f * Square(x / Width - 0.5f, y / Height - 0.5f);
            return lamp * hand * corners;
        }

        public Rgb Tint(Rgb color) => new(color.R * 1.03f, color.G * 0.98f, color.B * _warmth);

        private static float Square(float x, float y) => x * x + y * y;
    }

    private sealed class Table(SKColor[] wood, Random random)
    {
        private readonly bool _sideways = random.Next(2) == 0;
        private readonly float _zoom = random.Between(0.62f, 0.8f);
        private readonly float _offset = random.Between(0, 1000);

        public Rgb At(float x, float y)
        {
            var u = (_sideways ? y : x) * _zoom + _offset;
            var v = (_sideways ? x : y) * _zoom + _offset * 0.7f;
            var (column, row) = ((int)u, (int)v);
            var c = Mix(Wood(column, row), Wood(column + 1, row), Wood(column, row + 1), Wood(column + 1, row + 1), u - column, v - row);
            return new Rgb(ToLinear[(int)c.R], ToLinear[(int)c.G], ToLinear[(int)c.B]);
        }

        // The texture is seamless, so it simply repeats
        private SKColor Wood(int column, int row) => wood[(row & (TableSize - 1)) * TableSize + (column & (TableSize - 1))];
    }

    /// <summary>Two shadows on the table: a thin dark one where the paper touches it and a wide soft one further away.</summary>
    private sealed class Shadow
    {
        private const int Columns = Width / ShadowStep;
        private const int Rows = Height / ShadowStep;

        private readonly float[] _near;
        private readonly float[] _far;

        public Shadow(CrumpledSheet sheet, Camera camera)
        {
            var mask = new float[Columns * Rows];
            Parallel.For(0, Rows, row =>
            {
                for (var column = 0; column < Columns; column++)
                {
                    var (u, v) = camera.ToPaper(column * ShadowStep, row * ShadowStep, sheet);
                    mask[row * Columns + column] = sheet.Coverage(u, v, camera.Scale);
                }
            });
            _near = Blur(mask, 3);
            _far = Blur(mask, 16);
        }

        public float At(float x, float y) => (1 - 0.60f * Sample(_near, x - 11, y - 14)) * (1 - 0.50f * Sample(_far, x - 30, y - 38));

        private static float Sample(float[] mask, float x, float y)
        {
            x = Math.Clamp(x / ShadowStep, 0, Columns - 1.01f);
            y = Math.Clamp(y / ShadowStep, 0, Rows - 1.01f);
            var i = (int)y * Columns + (int)x;
            var (dx, dy) = (x - (int)x, y - (int)y);
            return (mask[i] * (1 - dx) + mask[i + 1] * dx) * (1 - dy) + (mask[i + Columns] * (1 - dx) + mask[i + Columns + 1] * dx) * dy;
        }

        // A box blur done twice looks like a Gaussian blur
        private static float[] Blur(float[] mask, int radius)
        {
            for (var pass = 0; pass < 2; pass++)
            {
                mask = BlurLines(mask, radius, Rows, Columns, lineStep: Columns, pixelStep: 1);
                mask = BlurLines(mask, radius, Columns, Rows, lineStep: 1, pixelStep: Columns);
            }

            return mask;
        }

        private static float[] BlurLines(float[] source, int radius, int lines, int length, int lineStep, int pixelStep)
        {
            var result = new float[source.Length];
            for (var line = 0; line < lines; line++)
            {
                float At(int i) => source[line * lineStep + Math.Clamp(i, 0, length - 1) * pixelStep];

                // Running sum: one value enters the window, one leaves it
                var sum = 0f;
                for (var i = -radius; i <= radius; i++)
                {
                    sum += At(i);
                }

                for (var i = 0; i < length; i++)
                {
                    result[line * lineStep + i * pixelStep] = sum / (2 * radius + 1);
                    sum += At(i + radius + 1) - At(i - radius);
                }
            }

            return result;
        }
    }
}
