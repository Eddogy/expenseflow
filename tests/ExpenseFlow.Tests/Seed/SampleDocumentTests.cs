using System.Globalization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using ExpenseFlow.Infrastructure.Seed.Documents;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Seed;

// Demo receipts must pass the same checks as files uploaded by people: real JPG or PDF content and at most 5 MB.
public class SampleDocumentTests
{
    private static readonly SampleParty Seller = new("Oktana, UAB", "OKTANA", "Savanorių pr. 418, Kaunas", "301203311", "LT100098626718");
    private static readonly SampleParty Buyer = new("Logitera, UAB", "Logitera", "Sandėlių g. 52, Kaunas", "304109314", "LT100084010612");
    private static readonly SampleDocuments Documents = new();

    private static SampleSale Sale(DocumentType type) =>
        new(Seller, Buyer, SampleLogo.Wide, "318/072", new DateTime(2026, 12, 14, 8, 14, 0),
            [new SampleLine("Dyzelinas", 24.68m, 1.829m, "l")], VatRate: 21, type);

    [Theory]
    [InlineData(DocumentType.CashReceipt, "image/jpeg")]
    [InlineData(DocumentType.VatInvoice, "application/pdf")]
    [InlineData(DocumentType.Other, "application/pdf")]
    public void Create_ReturnsFileThatUploadWouldAccept(DocumentType type, string contentType)
    {
        var file = Documents.Create(Sale(type), photoSeed: 1);

        Assert.Equal(contentType, file.ContentType);
        Assert.Equal(contentType, FileSignature.Detect(file.Content)?.ContentType);
        Assert.InRange(file.Content.Length, 10_000, FileSignature.MaxFileSize);
        // Also a check of the cleaner on a real picture: nothing to remove, nothing lost
        Assert.Equal(file.Content, PhotoMetadata.Remove(file.Content, contentType));
    }

    [Fact]
    public void Create_SameSeed_GivesSamePhoto_OtherSeed_GivesAnother()
    {
        var first = Documents.Create(Sale(DocumentType.CashReceipt), photoSeed: 1).Content;

        Assert.Equal(first, Documents.Create(Sale(DocumentType.CashReceipt), photoSeed: 1).Content);
        Assert.NotEqual(first, Documents.Create(Sale(DocumentType.CashReceipt), photoSeed: 2).Content);
    }

    [Theory]
    [InlineData(ExpenseCategory.Accommodation, "Vienvietis kambarys, naktis", 2)]
    [InlineData(ExpenseCategory.Meals, "Lašišos kepsnys", 1)]
    [InlineData(ExpenseCategory.Transport, "Skrydis Kaunas–Dublinas–Kaunas", 2)]
    [InlineData(ExpenseCategory.Transport, "Skrydis į miestą, kurio nėra sąraše", 1)] // no such airport: an ordinary ride, not an error
    [InlineData(ExpenseCategory.Transport, "Kelionė: Laisvės al. – Kauno oro uostas", 1)]
    [InlineData(ExpenseCategory.Transport, "Automobilio nuoma, min.", 26)]
    [InlineData(ExpenseCategory.Communications, "Planas „Verslas L“", 2)]
    [InlineData(ExpenseCategory.Equipment, "Išorinis diskas, 1 TB", 1)]
    public void Create_EveryTradeHasItsOwnInvoice(ExpenseCategory category, string product, int quantity)
    {
        var sale = Sale(DocumentType.VatInvoice) with { Category = category, Lines = [new SampleLine(product, quantity, 68m, null)], Person = "Paulius Jankauskas" };

        Assert.Equal("application/pdf", FileSignature.Detect(Documents.Create(sale, photoSeed: 1).Content)?.ContentType);
    }

    [Fact]
    public async Task EverySellerWithAMark_HasItsDrawing()
    {
        var data = await SeedData.LoadAsync(TestContext.Current.CancellationToken);

        Assert.All(data.Vendors.Where(v => v.Mark is not null), v =>
            Assert.NotNull(typeof(SeedData).Assembly.GetManifestResourceInfo($"ExpenseFlow.Seed.Documents.mark-{v.Mark}.svg")));
    }

    [Theory]
    [InlineData("0.05", "Nulis eurų, 5 ct")]
    [InlineData("1", "Vienas euras, 0 ct")]
    [InlineData("12.40", "Dvylika eurų, 40 ct")]
    [InlineData("21.99", "Dvidešimt vienas euras, 99 ct")]
    [InlineData("110", "Šimtas dešimt eurų, 0 ct")]
    [InlineData("342.02", "Trys šimtai keturiasdešimt du eurai, 2 ct")]
    [InlineData("1000", "Tūkstantis eurų, 0 ct")]
    [InlineData("21911.10", "Dvidešimt vienas tūkstantis devyni šimtai vienuolika eurų, 10 ct")]
    public void AmountInWords_FollowsLithuanianEndings(string amount, string words) =>
        Assert.Equal(words, AmountInWords.Lithuanian(decimal.Parse(amount, CultureInfo.InvariantCulture)));

    [Fact]
    public async Task EveryExpense_AmountEqualsSumOfItsLines()
    {
        var data = await SeedData.LoadAsync(TestContext.Current.CancellationToken);

        Assert.All(data.Expenses, e => Assert.Equal(e.Amount, e.Items.Sum(line => line.Total)));
    }

    [Fact]
    public async Task WriteMissing_CreatesOnlyMissingFiles_AndSavesTheirSize()
    {
        var ct = TestContext.Current.CancellationToken;
        var time = new FakeTimeProvider(new DateTimeOffset(2026, 11, 24, 9, 0, 0, TimeSpan.Zero));
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options, time);
        await new DbSeeder(db, time, NullLogger<DbSeeder>.Instance).SeedAsync(ct);

        // All files except one photo and one invoice are already there
        var photo = await db.Receipts.FirstAsync(r => r.ContentType == "image/jpeg", ct);
        var invoice = await db.Receipts.FirstAsync(r => r.ContentType == "application/pdf", ct);
        var storage = new MemoryStorage();
        foreach (var name in await db.Receipts.Where(r => r != photo && r != invoice).Select(r => r.StoredName).ToListAsync(ct))
        {
            storage.Files[name] = [1];
        }

        var writer = new SampleDocumentWriter(null!, Documents, NullLogger<SampleDocumentWriter>.Instance);
        Assert.Equal(2, await writer.WriteMissingAsync(db, storage, ct));
        Assert.Equal(0, await writer.WriteMissingAsync(db, storage, ct));

        Assert.Equal(storage.Files[photo.StoredName].Length, photo.FileSize);
        Assert.Equal(64, invoice.Sha256?.Length);
    }

    private sealed class MemoryStorage : IReceiptStorage
    {
        public Dictionary<string, byte[]> Files { get; } = [];

        public async Task SaveAsync(string storedName, Stream content, CancellationToken ct = default)
        {
            using var copy = new MemoryStream();
            await content.CopyToAsync(copy, ct);
            Files.Add(storedName, copy.ToArray());
        }

        public Task<Stream?> OpenReadAsync(string storedName, CancellationToken ct = default) =>
            Task.FromResult<Stream?>(Files.TryGetValue(storedName, out var bytes) ? new MemoryStream(bytes) : null);

        public Task DeleteAsync(string storedName, CancellationToken ct = default)
        {
            Files.Remove(storedName);
            return Task.CompletedTask;
        }
    }
}
