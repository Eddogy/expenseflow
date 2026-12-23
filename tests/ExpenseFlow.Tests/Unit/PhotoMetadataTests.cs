using System.Text;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Unit;

public class PhotoMetadataTests
{
    private const string Secret = "GPS 54.8985 N 23.9036 E";

    private static bool Contains(byte[] file, string text) => Encoding.Latin1.GetString(file).Contains(text, StringComparison.Ordinal);

    [Fact]
    public void Jpeg_LocationAndComments_AreRemoved_PictureStays()
    {
        var photo = TestPhoto.Jpeg("picture-data", 0,
            TestPhoto.Exif(1, Secret), TestPhoto.Segment(0xED, "IPTC author"u8), TestPhoto.Segment(0xFE, "comment"u8),
            TestPhoto.Segment(0xE2, "ICC_PROFILE\0colours"u8));

        var clean = PhotoMetadata.Remove(photo, "image/jpeg");

        Assert.NotNull(clean);
        Assert.False(Contains(clean, Secret));
        Assert.False(Contains(clean, "IPTC author"));
        Assert.False(Contains(clean, "comment"));
        Assert.True(Contains(clean, "picture-data"));
        Assert.True(Contains(clean, "ICC_PROFILE")); // without it the colours would change
    }

    [Fact]
    public void Jpeg_RotatedPhoto_KeepsOnlyTheRotation()
    {
        var clean = PhotoMetadata.Remove(TestPhoto.Jpeg("x", 0, TestPhoto.Exif(6, Secret)), "image/jpeg");

        Assert.NotNull(clean);
        Assert.True(Contains(clean, "Exif"));
        Assert.False(Contains(clean, Secret));
        // Cleaning again changes nothing: the block we write is one we can read
        Assert.Equal(clean, PhotoMetadata.Remove(clean, "image/jpeg"));
    }

    [Fact]
    public void Jpeg_DataAfterTheEnd_IsDropped() // "motion photos" append a video
    {
        byte[] photo = [.. TestPhoto.Jpeg(), .. "hidden video"u8];

        Assert.Equal(TestPhoto.Jpeg(), PhotoMetadata.Remove(photo, "image/jpeg"));
    }

    [Fact]
    public void Jpeg_CutOff_IsRefused()
    {
        var photo = TestPhoto.Jpeg();

        Assert.Null(PhotoMetadata.Remove(photo[..^2], "image/jpeg"));
        Assert.Null(PhotoMetadata.Remove([0xFF, 0xD8, 0xFF, 0xE0, 0xFF, 0xFF, 1], "image/jpeg"));
    }

    [Fact]
    public void Png_TextAndExif_AreRemoved()
    {
        var clean = PhotoMetadata.Remove(TestPhoto.Png(
            TestPhoto.PngChunk("IHDR", "header"), TestPhoto.PngChunk("eXIf", Secret), TestPhoto.PngChunk("tEXt", "Author Jonas"),
            TestPhoto.PngChunk("IDAT", "pixels"), TestPhoto.PngChunk("IEND", "")), "image/png");

        Assert.Equal(TestPhoto.Png(TestPhoto.PngChunk("IHDR", "header"), TestPhoto.PngChunk("IDAT", "pixels"), TestPhoto.PngChunk("IEND", "")), clean);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(7)]
    [InlineData(42)]
    public void DamagedFiles_NeverCrash(int seed) // an upload is a stranger's input
    {
        var random = new Random(seed);
        var original = TestPhoto.Jpeg("picture-data", 50, TestPhoto.Exif(6, Secret));
        for (var i = 0; i < 5000; i++)
        {
            var broken = original.ToArray();
            for (var k = 0; k < 4; k++)
            {
                broken[random.Next(3, broken.Length)] = (byte)random.Next(256);
            }

            _ = PhotoMetadata.Remove(broken[..random.Next(4, broken.Length)], "image/jpeg");
            _ = PhotoMetadata.Remove(broken, "image/png");
        }
    }
}
