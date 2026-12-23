using System.Net;
using System.Text;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Vat;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;

namespace ExpenseFlow.Tests.Unit;

// How the answers of the European register are read. They are copied from its own test service, which answers by the number: 100 – valid, 200 – not, 301 – the country is down.
public sealed class ViesVatRegistryTests : IDisposable
{
    private readonly StubHandler _handler = new();
    private readonly MemoryCache _cache = new(new MemoryCacheOptions());

    private ViesVatRegistry Registry() =>
        new(new HttpClient(_handler) { BaseAddress = new Uri("https://register.test/") }, _cache, NullLogger<ViesVatRegistry>.Instance);

    [Fact]
    public async Task Valid_GivesNameAndAddress()
    {
        _handler.Answer = """{"countryCode":"LT","vatNumber":"100","valid":true,"name":"John Doe","address":"123 Main St, Anytown, UK"}""";

        var answer = await Registry().FindAsync("LT100000001", TestContext.Current.CancellationToken);

        Assert.Equal(new VatRegistryAnswer(VatRegistration.Registered, "John Doe", "123 Main St, Anytown, UK"), answer);
        Assert.Equal("https://register.test/check-vat-number", _handler.LastAddress);
        Assert.Contains("\"countryCode\":\"LT\",\"vatNumber\":\"100000001\"", _handler.LastBody);
    }

    [Fact]
    public async Task NameNotShownByTheCountry_IsEmpty()
    {
        _handler.Answer = """{"valid":true,"name":"---","address":"---"}""";
        Assert.Equal(new VatRegistryAnswer(VatRegistration.Registered), await Registry().FindAsync("DE123456789", TestContext.Current.CancellationToken));
    }

    [Theory]
    [InlineData("""{"valid":false,"name":"---","address":"---"}""", VatRegistration.NotRegistered)]
    [InlineData("""{"actionSucceed":false,"errorWrappers":[{"error":"MS_UNAVAILABLE"}]}""", VatRegistration.Unknown)]
    [InlineData("<html>Service unavailable</html>", VatRegistration.Unknown)]
    public async Task OtherAnswers(string body, VatRegistration expected)
    {
        _handler.Answer = body;
        Assert.Equal(expected, (await Registry().FindAsync("LT100000001", TestContext.Current.CancellationToken)).Registration);
    }

    [Fact]
    public async Task ServerErrorOrNoConnection_IsUnknown_AndTheNextTryAsksAgain()
    {
        _handler.Status = HttpStatusCode.InternalServerError;
        Assert.Equal(VatRegistryAnswer.Unknown, await Registry().FindAsync("LT100000001", TestContext.Current.CancellationToken));

        _handler.Fails = true;
        Assert.Equal(VatRegistryAnswer.Unknown, await Registry().FindAsync("LT100000001", TestContext.Current.CancellationToken));
        Assert.Equal(2, _handler.Calls);
    }

    [Fact]
    public async Task AnswerIsKeptForAWhile()
    {
        _handler.Answer = """{"valid":true,"name":"Oktana","address":"Kaunas"}""";
        await Registry().FindAsync("LT100000001", TestContext.Current.CancellationToken);
        await Registry().FindAsync("LT100000001", TestContext.Current.CancellationToken);
        Assert.Equal(1, _handler.Calls);
    }

    [Fact]
    public async Task CountryOutsideTheRegister_IsNotAsked()
    {
        Assert.Equal(VatRegistryAnswer.Unknown, await Registry().FindAsync("US123456789", TestContext.Current.CancellationToken));
        Assert.Equal(0, _handler.Calls);
    }

    // The addresses are real forms of the register: Lithuania, Latvia, Estonia, and one without a city
    [Theory]
    [InlineData("Naugarduko g. 84, Vilniaus m., Vilniaus m. sav.", "Vilnius")]
    [InlineData("Tiltų g. 23, Klaipėda", "Klaipėda")]
    [InlineData("Lauko g. 3, Pagirių k., Vilniaus r. sav.", "Pagirių k.")]
    [InlineData("Brīvības iela 214, Rīga, LV-1039", "Rīga")]
    [InlineData("Lootsa tn 8\n11415 Tallinn", "Tallinn")]
    [InlineData("Lauko g. 3", "Lauko g. 3")]
    [InlineData(null, "")]
    public void City_IsReadFromTheAddress(string? address, string expected) => Assert.Equal(expected, RegistryAddress.CityOf(address));

    public void Dispose()
    {
        _cache.Dispose();
        _handler.Dispose();
    }

    private sealed class StubHandler : HttpMessageHandler
    {
        public string Answer { get; set; } = "{}";
        public HttpStatusCode Status { get; set; } = HttpStatusCode.OK;
        public bool Fails { get; set; }
        public int Calls { get; private set; }
        public string? LastAddress { get; private set; }
        public string LastBody { get; private set; } = string.Empty;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            LastAddress = request.RequestUri?.ToString();
            LastBody = await request.Content!.ReadAsStringAsync(cancellationToken);
            return Fails
                ? throw new HttpRequestException("No connection.")
                : new HttpResponseMessage(Status) { Content = new StringContent(Answer, Encoding.UTF8, "application/json") };
        }
    }
}
