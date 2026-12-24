using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.TestBank.Api;

/// <summary>Only a client with the key may send payments and ask about them. Real banks use certificates for this.</summary>
public sealed class ApiKeyFilter(IOptions<BankOptions> options) : IEndpointFilter
{
    private const string Scheme = "Bearer ";

    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var expected = options.Value.ApiKey;
        var header = context.HttpContext.Request.Headers.Authorization.ToString();
        var given = header.StartsWith(Scheme, StringComparison.Ordinal) ? header[Scheme.Length..] : string.Empty;

        // Compared in constant time: the time of the answer must not reveal how many characters were right
        return expected.Length == 0 || CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given), Encoding.UTF8.GetBytes(expected))
            ? await next(context)
            : PaymentApi.Problem(StatusCodes.Status401Unauthorized, "TOKEN_INVALID", "The key of the client is wrong.");
    }
}
