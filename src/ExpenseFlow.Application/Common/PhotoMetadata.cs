using System.Buffers.Binary;

namespace ExpenseFlow.Application.Common;

/// <summary>
/// Removes hidden data from an uploaded photo: a phone writes in where the picture was taken, when, and on which device,
/// and an accountant has no business knowing an employee's home address. The picture itself is not re-encoded, so the
/// evidence stays exactly as photographed. Only the rotation is kept, otherwise portrait photos would lie on their side.
/// </summary>
public static class PhotoMetadata
{
    private const byte Marker = 0xFF;
    private const byte StartOfImage = 0xD8;
    private const byte EndOfImage = 0xD9;
    private const byte StartOfScan = 0xDA;
    private const byte App0 = 0xE0;
    private const byte App1 = 0xE1;
    private const byte App2 = 0xE2;
    private const byte App14 = 0xEE;
    private const byte App15 = 0xEF;
    private const byte Comment = 0xFE;

    private static readonly string[] PngChunksToDrop = ["eXIf", "tEXt", "zTXt", "iTXt", "tIME"];

    /// <summary>The same picture without hidden data, or null when the file is damaged. PDF files pass unchanged.</summary>
    public static byte[]? Remove(byte[] file, string contentType) => contentType switch
    {
        "image/jpeg" => CleanJpeg(file),
        "image/png" => CleanPng(file),
        _ => file,
    };

    // A JPEG is a chain of segments: FF, type, two length bytes, data. Picture data follows a "start of scan" segment.
    private static byte[]? CleanJpeg(ReadOnlySpan<byte> file)
    {
        using var clean = new MemoryStream(file.Length);
        clean.Write(file[..2]);
        var position = 2;
        while (position + 2 <= file.Length)
        {
            if (file[position] != Marker)
            {
                return null;
            }

            var type = file[position + 1];
            if (type == Marker) // padding between segments
            {
                position++;
                continue;
            }

            if (type == EndOfImage)
            {
                // Everything after the end is dropped too: some phones hide a short video there
                clean.Write([Marker, EndOfImage]);
                return clean.ToArray();
            }

            if (position + 4 > file.Length)
            {
                return null;
            }

            var length = 2 + BinaryPrimitives.ReadUInt16BigEndian(file[(position + 2)..]);
            if (length < 4 || position + length > file.Length)
            {
                return null;
            }

            var segment = file.Slice(position, length);
            position += length;
            if (IsNeededToDraw(type, segment))
            {
                clean.Write(segment);
            }
            else if (type == App1 && ReadRotation(segment) is var rotation and > 1)
            {
                clean.Write(RotationOnly(rotation));
            }

            if (type == StartOfScan)
            {
                var end = EndOfScan(file, position);
                clean.Write(file[position..end]);
                position = end;
            }
        }

        return null; // no end marker: the upload was cut off
    }

    /// <summary>Keeps everything except application data, of which only JFIF, the colour profile and Adobe's colour flag matter.</summary>
    private static bool IsNeededToDraw(byte type, ReadOnlySpan<byte> segment) => type switch
    {
        App0 or App14 => true,
        App2 => segment[4..].StartsWith("ICC_PROFILE"u8),
        (>= App1 and <= App15) or Comment => false,
        _ => true,
    };

    /// <summary>In picture data FF is always followed by 00 or by a restart mark (D0–D7); anything else starts a new segment.</summary>
    private static int EndOfScan(ReadOnlySpan<byte> file, int position)
    {
        while (position + 1 < file.Length)
        {
            if (file[position] == Marker && file[position + 1] is not (0x00 or (>= 0xD0 and <= 0xD7)))
            {
                return position;
            }

            position++;
        }

        return file.Length;
    }

    /// <summary>EXIF tag 0x0112: 1 is upright, 2–8 are turned or mirrored. 0 when the tag is missing.</summary>
    private static ushort ReadRotation(ReadOnlySpan<byte> segment)
    {
        const int header = 10; // marker, length and "Exif\0\0"
        if (segment.Length < header + 8 || !segment[4..].StartsWith("Exif\0\0"u8))
        {
            return 0;
        }

        var tiff = segment[header..];
        var little = tiff[0] == (byte)'I';
        var directory = Read32(tiff[4..], little);
        if (directory < 8 || directory + 2 > tiff.Length)
        {
            return 0;
        }

        var count = Read16(tiff[(int)directory..], little);
        for (var i = 0; i < count; i++)
        {
            var entry = (int)directory + 2 + (i * 12);
            if (entry + 12 > tiff.Length)
            {
                return 0;
            }

            if (Read16(tiff[entry..], little) == 0x0112)
            {
                var value = Read16(tiff[(entry + 8)..], little);
                return value is >= 1 and <= 8 ? value : (ushort)0;
            }
        }

        return 0;
    }

    private static ushort Read16(ReadOnlySpan<byte> bytes, bool little) =>
        little ? BinaryPrimitives.ReadUInt16LittleEndian(bytes) : BinaryPrimitives.ReadUInt16BigEndian(bytes);

    private static long Read32(ReadOnlySpan<byte> bytes, bool little) =>
        little ? BinaryPrimitives.ReadUInt32LittleEndian(bytes) : BinaryPrimitives.ReadUInt32BigEndian(bytes);

    /// <summary>The smallest valid EXIF block: one directory with one tag.</summary>
    private static byte[] RotationOnly(ushort rotation) =>
    [
        Marker, App1, 0x00, 0x22,
        (byte)'E', (byte)'x', (byte)'i', (byte)'f', 0, 0,
        (byte)'M', (byte)'M', 0x00, 0x2A, 0, 0, 0, 8, // big-endian, directory at byte 8
        0x00, 0x01,                                   // one tag:
        0x01, 0x12, 0x00, 0x03, 0, 0, 0, 1, 0x00, (byte)rotation, 0, 0,
        0, 0, 0, 0,                                   // no more directories
    ];

    // A PNG is a signature and a chain of chunks: length, four-letter name, data, checksum
    private static byte[]? CleanPng(ReadOnlySpan<byte> file)
    {
        const int signature = 8;
        using var clean = new MemoryStream(file.Length);
        clean.Write(file[..signature]);
        var position = signature;
        while (position + 12 <= file.Length)
        {
            var length = 12L + BinaryPrimitives.ReadUInt32BigEndian(file[position..]);
            if (position + length > file.Length)
            {
                return null;
            }

            var chunk = file.Slice(position, (int)length);
            var name = System.Text.Encoding.ASCII.GetString(chunk.Slice(4, 4));
            position += (int)length;
            if (!PngChunksToDrop.Contains(name))
            {
                clean.Write(chunk);
            }

            if (name == "IEND")
            {
                return clean.ToArray();
            }
        }

        return null;
    }
}
