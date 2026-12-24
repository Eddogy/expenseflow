#:project ../../ExpenseFlow.Infrastructure
#:package Microsoft.EntityFrameworkCore.InMemory
#:property PublishAot=false
#:property NoWarn=$(NoWarn);CA2007

// Draws the sample receipts and invoices on this computer, because a browser cannot, and writes a list of them.
//   dotnet run --file src/ExpenseFlow.Demo/tools/make-samples.cs -- <folder>
using System.Text.Json;
using ExpenseFlow.Application;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Options;
using ExpenseFlow.Infrastructure;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using ExpenseFlow.Infrastructure.Seed.Documents;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

var folder = Path.GetFullPath(args is [var first, ..] ? first : throw new ArgumentException("Where should the samples go?"));
if (Directory.Exists(folder) && Directory.EnumerateFileSystemEntries(folder).Any())
{
    throw new InvalidOperationException($"{folder} must be empty: old documents have old dates on them.");
}

var services = new ServiceCollection()
    .AddLogging()
    .AddSingleton(TimeProvider.System)
    .AddApplication()
    .AddInfrastructure(database => database.UseInMemoryDatabase("samples"))
    .AddSampleDocuments()
    .Configure<StorageOptions>(o => o.ReceiptsPath = folder);
await using var provider = services.BuildServiceProvider();
await using var scope = provider.CreateAsyncScope();

// The same data and the same dates as the demonstration will have
var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
await scope.ServiceProvider.GetRequiredService<DbSeeder>().SeedAsync();
var written = await ActivatorUtilities.CreateInstance<SampleDocumentWriter>(provider)
    .WriteMissingAsync(db, scope.ServiceProvider.GetRequiredService<IReceiptStorage>());

var files = await db.Receipts.Where(r => r.Sha256 != null).ToDictionaryAsync(r => r.StoredName, r => new { size = r.FileSize, sha256 = r.Sha256 });
await File.WriteAllTextAsync(Path.Combine(folder, "list.json"),
    JsonSerializer.Serialize(new { madeOn = LtTime.Today(TimeProvider.System), files }));

// Three more that nobody has handed in yet: a visitor without a receipt at hand takes one of these
var yesterday = LtTime.Today(TimeProvider.System).AddDays(-1);
var seed = await SeedData.LoadAsync();
var drawing = provider.GetRequiredService<SampleDocuments>();
ToTry[] toTry =
[
    new("fuel", VendorId: 2, "871/203", new(7, 48), ExpenseCategory.Fuel, DocumentType.CashReceipt, 21, BuyerNamed: true,
        [new("Dyzelinas", 31.4m, 1.769m, "l")]),
    new("meal", VendorId: 8, "190/341", new(12, 26), ExpenseCategory.Meals, DocumentType.CashReceipt, 21, BuyerNamed: false,
        [new("Dienos sriuba", 1, 4.2m, null), new("Sumuštinis su vištiena", 1, 5.9m, null), new("Juoda kava", 1, 2.7m, null)]),
    new("hotel", VendorId: 19, "TUV-26-0912", new(0, 0), ExpenseCategory.Accommodation, DocumentType.Invoice, 12, BuyerNamed: false,
        [new("Vienvietis kambarys, naktis", 2, 68m, null)]),
];
var offered = new List<object>();
foreach (var item in toTry)
{
    var vendor = seed.Vendors.Single(v => v.Id == item.VendorId);
    var sale = new SampleSale(
        new SampleParty(vendor.Name, vendor.Brand, $"{vendor.Address}, {vendor.City}", vendor.CompanyCode, vendor.VatCode),
        new SampleParty(seed.Company.Name, seed.Company.Name, seed.Company.Address, seed.Company.CompanyCode, seed.Company.VatCode),
        vendor.Logo, item.Number, yesterday.ToDateTime(item.SoldAt), item.Lines, item.VatRate, item.Type, item.BuyerNamed);
    var file = drawing.Create(sale, photoSeed: 900 + offered.Count);
    await File.WriteAllBytesAsync(Path.Combine(folder, item.Name + file.Extension), file.Content);
    offered.Add(new
    {
        item.Name, file = item.Name + file.Extension, file.ContentType, expenseDate = yesterday, item.VendorId, category = item.Category.ToString(),
        amount = sale.Total, item.VatRate, documentType = item.Type.ToString(), item.BuyerNamed, receiptNumber = item.Number,
    });
}

await File.WriteAllTextAsync(Path.Combine(folder, "to-try.json"), JsonSerializer.Serialize(offered, JsonSerializerOptions.Web));
Console.WriteLine($"{written} + {offered.Count} documents in {folder}");

internal sealed record ToTry(
    string Name, int VendorId, string Number, TimeOnly SoldAt, ExpenseCategory Category, DocumentType Type, int VatRate, bool BuyerNamed,
    IReadOnlyList<SampleLine> Lines);
