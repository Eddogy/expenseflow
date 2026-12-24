using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using ExpenseFlow.Api.Auth;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Unit;

// The code a browser carries into the app. Its way over the network is tested in CompanySignInTests.
public sealed class AppSignInCodesTests
{
    private const string Secret = "the-app-has-kept-this-to-itself";

    private readonly FakeTimeProvider _time = new(DateTimeOffset.UtcNow);
    private readonly AppSignInCodes _codes;

    public AppSignInCodesTests() => _codes = new AppSignInCodes(_time);

    private string Issue() => _codes.Issue("user-1", Base64Url.EncodeToString(SHA256.HashData(Encoding.UTF8.GetBytes(Secret))));

    [Fact]
    public void RightSecretInTime_TellsWhoItIs() => Assert.Equal("user-1", _codes.Redeem(Issue(), Secret));

    [Fact]
    public void AfterAMinute_ItIsTooLate()
    {
        var code = Issue();
        _time.Advance(TimeSpan.FromSeconds(61));

        Assert.Null(_codes.Redeem(code, Secret));
    }

    // Otherwise whoever has the code could go on guessing
    [Fact]
    public void WrongSecret_SpendsTheCode()
    {
        var code = Issue();

        Assert.Null(_codes.Redeem(code, "a guess"));
        Assert.Null(_codes.Redeem(code, Secret));
    }

    [Fact]
    public void CodeNobodyIssued_IsNothing() => Assert.Null(_codes.Redeem("made-up", Secret));
}
