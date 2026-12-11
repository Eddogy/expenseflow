using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Našumo testai su 10 000 išlaidų; serveris veikia tame pačiame procese, todėl matuojamas serverio ir DB darbas, ne tinklas (NF9–NF11).
// Paleisti: dotnet test --project tests/ExpenseFlow.Tests --filter-trait "Category=Performance"

/// <summary>Bendra programa ir laikina DB su 10 000 išlaidų visiems našumo testams; rezultatai rašomi į failą.</summary>
public sealed class PerformanceFixture : IAsyncLifetime
{
    public const int TotalExpenses = 10_000;

    public ApiFactory Factory { get; } = new();
    public List<string> Results { get; } = [];

    public async ValueTask InitializeAsync()
    {
        await Factory.InitializeAsync();
        using var scope = Factory.Services.CreateScope(); // pirmas kreipimasis paleidžia API su migracijomis ir testiniais duomenimis
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await SeedAsync(db);
    }

    public async ValueTask DisposeAsync()
    {
        var path = Environment.GetEnvironmentVariable("PERF_OUT") ?? Path.Combine(AppContext.BaseDirectory, "perf-results.txt");
        await File.WriteAllLinesAsync(path, Results);
        await Factory.DisposeAsync();
    }

    /// <summary>70 % išlaidų – 2026 m. spalį (sunkiausias ataskaitos mėnuo); kuriamos per Expense metodus, kaip tikroje programoje.</summary>
    private static async Task SeedAsync(AppDbContext db)
    {
        var employees = await db.Employees.Select(e => e.Id).ToListAsync();
        var vendors = await db.Vendors.Select(v => v.Id).ToListAsync();
        var projects = await db.Projects.Select(p => p.Id).ToListAsync();
        var categories = new[]
        {
            ExpenseCategory.Degalai, ExpenseCategory.Maitinimas, ExpenseCategory.Transportas, ExpenseCategory.Apgyvendinimas,
            ExpenseCategory.Iranga, ExpenseCategory.Kita, ExpenseCategory.Rysiai,
        };
        var now = DateTime.UtcNow;
        var random = new Random(2026);

        for (var chunk = 0; chunk < TotalExpenses; chunk += 1000)
        {
            for (var i = chunk; i < chunk + 1000; i++)
            {
                var author = employees[i % employees.Count];
                var date = i % 10 < 7
                    ? new DateOnly(2026, 10, 1 + random.Next(31))
                    : new DateOnly(2026, 8, 1).AddDays(random.Next(112));
                var details = new ExpenseDetails(
                    vendors[random.Next(vendors.Count)], projects[random.Next(projects.Count)], date,
                    Math.Round(5m + (decimal)random.NextDouble() * 900m, 2), 21, null,
                    categories[random.Next(categories.Length)],
                    i % 3 == 0 ? DocumentType.PvmSaskaitaFaktura : DocumentType.KasosKvitas,
                    $"Našumo bandymas nr. {i}", null, $"PERF-{i:D5}");
                var expense = Expense.Create(author, details);
                expense.AddReceipt(new Receipt
                {
                    FileName = "perf.jpg",
                    StoredName = $"perf-{i}.jpg",
                    ContentType = "image/jpeg",
                    FileSize = 1000,
                    UploadedAt = now,
                }, author);

                var bucket = i % 10;
                if (bucket < 6)
                {
                    // Keturių akių principas: tvirtintojas ir apmokėtojas – ne autorius ir skirtingi žmonės (R11)
                    var approver = new[] { 2, 3, 4 }.First(id => id != author);
                    expense.Approve(approver, null, now);
                    if (bucket % 2 == 0)
                    {
                        var payer = new[] { 5, 1 }.First(id => id != author && id != approver);
                        expense.MarkPaid(payer, $"PAV-{i:D5}", now);
                    }
                }
                else if (bucket == 9)
                {
                    expense.Reject(new[] { 2, 3, 4 }.First(id => id != author), "Netinkamas dokumentas (našumo bandymas)", now);
                }

                db.Expenses.Add(expense);
            }

            await db.SaveChangesAsync();
            db.ChangeTracker.Clear(); // kad sekiklis neaugtų su kiekvienu paketu
        }
    }
}

[Trait("Category", "Integration")] // kad greitų testų filtras (be Docker) jų nepaleistų
[Trait("Category", "Performance")]
public sealed class PerformanceTests(PerformanceFixture fixture) : IClassFixture<PerformanceFixture>
{
    private const string Worker = "paulius.jankauskas@expenseflow.lt";
    private const string Manager = "egle.petrauskiene@expenseflow.lt";
    private const string Accountant = "gabija.zukauskiene@expenseflow.lt";
    private static readonly byte[] JpegStart = [0xFF, 0xD8, 0xFF, 0xE0];

    /// <summary>Matuoja 4 kvietimus, įskaitant pirmą šaltą, ir vertina lėčiausią.</summary>
    private async Task<double> MeasureAsync(string name, double limitSeconds, Func<Task<HttpResponseMessage>> call)
    {
        var times = new List<double>();
        for (var i = 0; i < 4; i++)
        {
            var watch = Stopwatch.StartNew();
            var response = await call();
            await response.Content.ReadAsByteArrayAsync(); // laikas apima ir viso atsakymo gavimą
            watch.Stop();
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            times.Add(watch.Elapsed.TotalSeconds);
        }

        var slowest = times.Max();
        fixture.Results.Add(string.Create(CultureInfo.InvariantCulture,
            $"{name} | riba < {limitSeconds:0.#} s | lėčiausias {slowest:0.000} s (pirmas, šaltas: {times[0].ToString("0.000", CultureInfo.InvariantCulture)}; toliau: {string.Join("; ", times.Skip(1).Select(t => t.ToString("0.000", CultureInfo.InvariantCulture)))})"));
        Assert.True(slowest < limitSeconds, $"{name}: {slowest:0.000} s ≥ {limitSeconds} s");
        return slowest;
    }

    [Fact]
    public async Task Database_Has10000Expenses()
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var count = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Expenses.CountAsync();

        Assert.True(count >= PerformanceFixture.TotalExpenses, $"Išlaidų: {count}");
        fixture.Results.Add($"Išlaidų duomenų bazėje: {count}");
    }

    [Fact]
    public async Task MyExpenses_List50_Under2Seconds() // NF9: darbuotojo sąrašas
    {
        var client = await fixture.Factory.LoginBrowserAsync(Worker);
        await MeasureAsync("Mano išlaidos (50 įrašų)", 2, () => client.GetAsync("/api/v1/expenses?pageSize=50"));
    }

    [Fact]
    public async Task AllExpenses_List50_Under2Seconds() // NF9: visos išlaidos (JOIN per 4 lenteles, visos 10 000)
    {
        var client = await fixture.Factory.LoginBrowserAsync(Accountant);
        // Įsitikiname, kad sąraše tikrai 10 000 išlaidų, o puslapyje – 50
        var page = await client.GetFromJsonAsync<AllExpensesPage>("/api/v1/expenses/all?pageSize=50", Json.Options);
        Assert.True(page!.TotalCount >= PerformanceFixture.TotalExpenses && page.Items.Count == 50, $"Iš viso: {page.TotalCount}, puslapyje: {page.Items.Count}");
        await MeasureAsync("Visos išlaidos (50 iš 10 000, JOIN per 4 lenteles)", 2, () => client.GetAsync("/api/v1/expenses/all?pageSize=50"));
        await MeasureAsync("Visos išlaidos, filtras „Pateikta“ ir rikiavimas pagal sumą", 2,
            () => client.GetAsync("/api/v1/expenses/all?pageSize=50&status=Pateikta&sort=amount_desc"));
    }

    [Fact]
    public async Task ApprovalQueue_AndDashboard_Under2Seconds() // NF9: vadovo eilė ir pradžios suvestinė
    {
        var manager = await fixture.Factory.LoginBrowserAsync(Manager);
        await MeasureAsync("Tvirtinimo eilė (vadovė)", 2, () => manager.GetAsync("/api/v1/approvals"));
        await MeasureAsync("Pradžios suvestinė (vadovė)", 2, () => manager.GetAsync("/api/v1/dashboard"));
    }

    [Fact]
    public async Task ExpenseWith5MbReceipt_Under3Seconds() // NF10: išlaida su didžiausiu leidžiamu dokumentu
    {
        var client = await fixture.Factory.LoginBrowserAsync(Worker);
        var form = await client.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.NotNull(form);
        var today = ExpenseFlow.Application.Common.LtTime.Today(TimeProvider.System);
        var project = form.Projects.First(p => p.StartDate <= today && (p.EndDate is null || p.EndDate >= today));
        var request = new ExpenseRequest(form.Vendors[2].Id, project.Id, today, 77.77m, 21, null,
            ExpenseCategory.Transportas, DocumentType.KasosKvitas, "Išlaida su 5 MB dokumentu", null, "PERF-BIG-1");
        var created = await client.PostAsJsonAsync("/api/v1/expenses", request, Json.Options);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var expense = await created.Content.ReadFromJsonAsync<ExpenseDetailsDto>(Json.Options);

        // Šiek tiek mažiau nei 5 MB riba: JPEG parašas ir atsitiktiniai baitai
        var bytes = new byte[5 * 1024 * 1024 - 1024];
        new Random(7).NextBytes(bytes);
        JpegStart.CopyTo(bytes, 0);
        using var form5 = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        form5.Add(file, "File", "didelis.jpg");
        var watch = Stopwatch.StartNew();
        var upload = await client.PostAsync($"/api/v1/expenses/{expense!.Id}/receipts", form5);
        watch.Stop();
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        var uploadSeconds = watch.Elapsed.TotalSeconds;
        var receipt = await upload.Content.ReadFromJsonAsync<ReceiptDto>(Json.Options);

        fixture.Results.Add(string.Create(CultureInfo.InvariantCulture, $"5 MB dokumento įkėlimas | riba < 3 s | išmatuota {uploadSeconds:0.000} s"));
        Assert.True(uploadSeconds < 3, $"Įkėlimas: {uploadSeconds:0.000} s");
        await MeasureAsync("Išlaidos peržiūra (su 5 MB dokumentu)", 3, () => client.GetAsync($"/api/v1/expenses/{expense.Id}"));
        await MeasureAsync("5 MB dokumento atsisiuntimas", 3, () => client.GetAsync($"/api/v1/receipts/{receipt!.Id}/file"));
    }

    [Fact]
    public async Task MonthlyReport_PdfAndCsv_Under10Seconds() // NF11: sunkiausias mėnuo (apie 6 000 patvirtintų ar apmokėtų išlaidų)
    {
        var client = await fixture.Factory.LoginBrowserAsync(Accountant);
        // Ataskaitoje turi būti tūkstančiai eilučių, kitaip greitas laikas nieko neįrodytų
        var report = await client.GetFromJsonAsync<MonthlyReportDto>("/api/v1/reports/monthly?year=2026&month=10", Json.Options);
        Assert.True(report!.Rows.Count >= 3000, $"Ataskaitos eilučių: {report.Rows.Count}");
        fixture.Results.Add($"Mėnesio ataskaitos (2026-10) eilučių skaičius: {report.Rows.Count}");
        await MeasureAsync("Mėnesio ataskaita (JSON, 2026-10)", 10, () => client.GetAsync("/api/v1/reports/monthly?year=2026&month=10"));
        await MeasureAsync("Mėnesio ataskaita PDF (2026-10)", 10, () => client.GetAsync("/api/v1/reports/monthly/pdf?year=2026&month=10"));
        await MeasureAsync("Mėnesio eksportas CSV (2026-10)", 10, () => client.GetAsync("/api/v1/exports/monthly/csv?year=2026&month=10"));
    }
}
