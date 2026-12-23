using System.Buffers.Binary;

namespace ExpenseFlow.Tests.Support;

/// <summary>Tiny JPEG and PNG files with a correct structure, so tests can decide what is hidden inside.</summary>
public static class TestPhoto
{
    /// <summary>Different content gives a different file; the same file twice counts as a duplicate receipt.</summary>
    public static byte[] Jpeg(string content = "photo", int size = 0) => Jpeg(content, size, []);

    public static byte[] Jpeg(string content, int size, params byte[][] extraSegments) =>
    [
        0xFF, 0xD8,
        .. Segment(0xE0, "JFIF\0"u8),
        .. extraSegments.SelectMany(s => s),
        .. Segment(0xDA, [1, 1, 0, 0, 63, 0]),
        .. System.Text.Encoding.ASCII.GetBytes(content),
        .. new byte[size],
        0xFF, 0xD9,
    ];

    public static byte[] Segment(byte type, ReadOnlySpan<byte> data) =>
        [0xFF, type, (byte)((data.Length + 2) >> 8), (byte)(data.Length + 2), .. data];

    /// <summary>EXIF block as a phone writes it: rotation, and coordinates as readable text so a test can look for them.</summary>
    public static byte[] Exif(byte rotation, string secret) => Segment(0xE1,
    [
        .. "Exif\0\0"u8,
        (byte)'I', (byte)'I', 0x2A, 0, 8, 0, 0, 0,
        1, 0,
        0x12, 0x01, 3, 0, 1, 0, 0, 0, rotation, 0, 0, 0,
        0, 0, 0, 0,
        .. System.Text.Encoding.ASCII.GetBytes(secret),
    ]);

    public static byte[] PngChunk(string name, string data)
    {
        var chunk = new byte[12 + data.Length];
        BinaryPrimitives.WriteUInt32BigEndian(chunk, (uint)data.Length);
        System.Text.Encoding.ASCII.GetBytes(name).CopyTo(chunk, 4);
        System.Text.Encoding.ASCII.GetBytes(data).CopyTo(chunk, 8);
        return chunk;
    }

    public static byte[] Png(params byte[][] chunks) => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. chunks.SelectMany(c => c)];
}
