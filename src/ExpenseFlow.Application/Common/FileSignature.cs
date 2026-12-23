namespace ExpenseFlow.Application.Common;

/// <summary>Tells the type of a file by its content, the first "magic" bytes, and not by the extension or the header of the browser.</summary>
public static class FileSignature
{
    public const long MaxFileSize = 5 * 1024 * 1024; // 5 MB

    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF];
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    private static readonly byte[] Pdf = [0x25, 0x50, 0x44, 0x46, 0x2D]; // %PDF-

    /// <summary>Returns (content type, extension), or null if the file is not a JPG, PNG or PDF.</summary>
    public static (string ContentType, string Extension)? Detect(ReadOnlySpan<byte> header)
    {
        if (header.StartsWith(Jpeg))
        {
            return ("image/jpeg", ".jpg");
        }

        if (header.StartsWith(Png))
        {
            return ("image/png", ".png");
        }

        if (header.StartsWith(Pdf))
        {
            return ("application/pdf", ".pdf");
        }

        return null;
    }
}
