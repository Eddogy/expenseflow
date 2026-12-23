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
    [InlineData(DocumentType.KasosKvitas, "image/jpeg")]
    [InlineData(DocumentType.PvmSaskaitaFaktura, "application/pdf")]
    [InlineData(DocumentType.Kitas, "application/pdf")]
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
        var first = Documents.Create(Sale(DocumentType.KasosKvitas), photoSeed: 1).Content;

        Assert.Equal(first, Documents.Create(Sale(DocumentType.KasosKvitas), photoSeed: 1).Content);
        Assert.NotEqual(first, Documents.Create(Sale(DocumentType.KasosKvitas), photoSeed: 2).Content);
    }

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
