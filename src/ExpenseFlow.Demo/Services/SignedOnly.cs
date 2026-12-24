using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;

namespace ExpenseFlow.Demo.Services;

/// <summary>
/// Protects the sign-in cookie with a signature instead of encryption: .NET has no AES inside a browser.
/// Enough here, because the cookie never leaves the page of the person it belongs to. A real server encrypts it.
/// </summary>
public sealed class SignedOnly(byte[] key, string path = "") : IDataProtector
{
    public IDataProtector CreateProtector(string purpose) => new SignedOnly(key, $"{path}/{purpose}");

    public byte[] Protect(byte[] plaintext) => [.. Sign(plaintext), .. plaintext];

    public byte[] Unprotect(byte[] protectedData)
    {
        if (protectedData.Length < HMACSHA256.HashSizeInBytes)
        {
            throw new CryptographicException("Too short to be signed.");
        }

        var data = protectedData[HMACSHA256.HashSizeInBytes..];
        return CryptographicOperations.FixedTimeEquals(Sign(data), protectedData.AsSpan(0, HMACSHA256.HashSizeInBytes))
            ? data
            : throw new CryptographicException("The signature is wrong.");
    }

    private byte[] Sign(byte[] data)
    {
        byte[] signed = [.. Encoding.UTF8.GetBytes(path), .. data];
        return HMACSHA256.HashData(key, signed);
    }
}
