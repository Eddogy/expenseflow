using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Performance tests with 10,000 expenses. The server runs in the same process, so they measure the server and the database, not the network.
// Run: dotnet test --project tests/ExpenseFlow.Tests --filter-trait "Category=Performance"

/// <summary>One program and a temporary database with 10,000 expenses for all performance tests; the results go to a file.</summary>
public sealed class PerformanceFixture : IAsyncLifetime
{
    public const int TotalExpenses = 10_000;

    public ApiFactory Factory { get; } = new();
    public List<string> Results { get; } = [];

    public async ValueTask InitializeAsync()
    {
        await Factory.InitializeAsync();
        using var scope = Factory.Services.CreateScope(); // the first call starts the API with migrations and sample data
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await SeedAsync(db);
    }

    public async ValueTask DisposeAsync()
    {
        var path = Environment.GetEnvironmentVariable("PERF_OUT") ?? Path.Combine(AppContext.BaseDirectory, "perf-results.txt");
        await File.WriteAllLinesAsync(path, Results);
        await Factory.DisposeAsync();
    }

    /// <summary>70% of the expenses are in October 2026 (the hardest month for the report); made with the methods of Expense, as in the real program.</summary>
    private static async Task SeedAsync(AppDbContext db)
    {
        var employees = await db.Employees.Select(e => e.Id).ToListAsync();
        var vendors = await db.Vendors.Select(v => v.Id).ToListAsync();
        var projects = await db.Projects.Select(p => p.Id).ToListAsync();
        var categories = new[]
        {
            ExpenseCategory.Fuel, ExpenseCategory.Meals, ExpenseCategory.Transport, ExpenseCategory.Accommodation,
            ExpenseCategory.Equipment, ExpenseCategory.Other, ExpenseCategory.Communications,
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
                    i % 3 == 0 ? DocumentType.VatInvoice : DocumentType.CashReceipt,
                    $"Performance test no. {i}", null, $"PERF-{i:D5}");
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
                    // Four eyes: the approver and the payer are different people, and neither is the author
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
                    expense.Reject(new[] { 2, 3, 4 }.First(id => id != author), "Wrong document (performance test)", now);
                }

                db.Expenses.Add(expense);
            }

            await db.SaveChangesAsync();
            db.ChangeTracker.Clear(); // so that change tracking does not grow with every batch
        }
    }
}

[Trait("Category", "Integration")] // so that the filter of the quick tests (without Docker) does not run them
[Trait("Category", "Performance")]
public sealed class PerformanceTests(PerformanceFixture fixture) : IClassFixture<PerformanceFixture>
{
    private const string Worker = "paulius.jankauskas@logitera.lt";
    private const string Manager = "egle.petrauskiene@logitera.lt";
    private const string Accountant = "gabija.zukauskiene@logitera.lt";

    /// <summary>Measures 4 calls, the first cold one included, and judges by the slowest.</summary>
    private async Task<double> MeasureAsync(string name, double limitSeconds, Func<Task<HttpResponseMessage>> call)
    {
        var times = new List<double>();
        for (var i = 0; i < 4; i++)
        {
            var watch = Stopwatch.StartNew();
            var response = await call();
            await response.Content.ReadAsByteArrayAsync(); // the time includes receiving the whole answer
            watch.Stop();
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            times.Add(watch.Elapsed.TotalSeconds);
        }

        var slowest = times.Max();
        fixture.Results.Add(string.Create(CultureInfo.InvariantCulture,
            $"{name} | limit < {limitSeconds:0.#} s | slowest {slowest:0.000} s (first, cold: {times[0].ToString("0.000", CultureInfo.InvariantCulture)}; then: {string.Join("; ", times.Skip(1).Select(t => t.ToString("0.000", CultureInfo.InvariantCulture)))})"));
        Assert.True(slowest < limitSeconds, $"{name}: {slowest:0.000} s ≥ {limitSeconds} s");
        return slowest;
    }

    [Fact]
    public async Task Database_Has10000Expenses()
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var count = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Expenses.CountAsync();

        Assert.True(count >= PerformanceFixture.TotalExpenses, $"Expenses: {count}");
        fixture.Results.Add($"Expenses in the database: {count}");
    }

    [Fact]
    public async Task MyExpenses_List50_Under2Seconds() // the employee's list
    {
        var client = await fixture.Factory.LoginBrowserAsync(Worker);
        await MeasureAsync("My expenses (50 rows)", 2, () => client.GetAsync("/api/v1/expenses?pageSize=50"));
    }

    [Fact]
    public async Task AllExpenses_List50_Under2Seconds() // all expenses (4 tables joined, all 10,000 of them)
    {
        var client = await fixture.Factory.LoginBrowserAsync(Accountant);
        // Make sure that the list really has 10,000 expenses and the page has 50
        var page = await client.GetFromJsonAsync<AllExpensesPage>("/api/v1/expenses/all?pageSize=50", Json.Options);
        Assert.True(page!.TotalCount >= PerformanceFixture.TotalExpenses && page.Items.Count == 50, $"Total: {page.TotalCount}, on the page: {page.Items.Count}");
        await MeasureAsync("All expenses (50 of 10,000, four tables joined)", 2, () => client.GetAsync("/api/v1/expenses/all?pageSize=50"));
        await MeasureAsync("All expenses, only submitted, sorted by amount", 2,
            () => client.GetAsync("/api/v1/expenses/all?pageSize=50&status=Submitted&sort=amount_desc"));
    }

    [Fact]
    public async Task ApprovalQueue_AndDashboard_Under2Seconds() // the manager's queue and the home page
    {
        var manager = await fixture.Factory.LoginBrowserAsync(Manager);
        await MeasureAsync("Approval queue (manager)", 2, () => manager.GetAsync("/api/v1/approvals"));
        await MeasureAsync("Home page (manager)", 2, () => manager.GetAsync("/api/v1/dashboard"));
    }

    [Fact]
    public async Task ExpenseWith5MbReceipt_Under3Seconds() // an expense with the largest allowed document
    {
        var client = await fixture.Factory.LoginBrowserAsync(Worker);
        var form = await client.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.NotNull(form);
        var today = ExpenseFlow.Application.Common.LtTime.Today(TimeProvider.System);
        var project = form.Projects.First(p => p.StartDate <= today && (p.EndDate is null || p.EndDate >= today));
        var request = new ExpenseRequest(form.Vendors[2].Id, project.Id, today, 77.77m, 21, null,
            ExpenseCategory.Transport, DocumentType.CashReceipt, "Expense with a 5 MB document", null, "PERF-BIG-1");
        var created = await client.PostAsJsonAsync("/api/v1/expenses", request, Json.Options);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var expense = await created.Content.ReadFromJsonAsync<ExpenseDetailsDto>(Json.Options);

        // Just under the 5 MB limit
        var bytes = TestPhoto.Jpeg("big photo", 5 * 1024 * 1024 - 1024);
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

        fixture.Results.Add(string.Create(CultureInfo.InvariantCulture, $"Uploading a 5 MB document | limit < 3 s | measured {uploadSeconds:0.000} s"));
        Assert.True(uploadSeconds < 3, $"Upload: {uploadSeconds:0.000} s");
        await MeasureAsync("One expense (with a 5 MB document)", 3, () => client.GetAsync($"/api/v1/expenses/{expense.Id}"));
        await MeasureAsync("5 MB dokumento atsisiuntimas", 3, () => client.GetAsync($"/api/v1/receipts/{receipt!.Id}/file"));
    }

    [Fact]
    public async Task MonthlyReport_PdfAndCsv_Under10Seconds() // the hardest month (about 6,000 approved or paid expenses)
    {
        var client = await fixture.Factory.LoginBrowserAsync(Accountant);
        // The report must have thousands of rows, otherwise a quick time would prove nothing
        var report = await client.GetFromJsonAsync<MonthlyReportDto>("/api/v1/reports/monthly?year=2026&month=10", Json.Options);
        Assert.True(report!.Rows.Count >= 3000, $"Rows of the report: {report.Rows.Count}");
        fixture.Results.Add($"Rows of the monthly report (2026-10): {report.Rows.Count}");
        await MeasureAsync("Monthly report (JSON, 2026-10)", 10, () => client.GetAsync("/api/v1/reports/monthly?year=2026&month=10"));
        await MeasureAsync("Monthly report PDF (2026-10)", 10, () => client.GetAsync("/api/v1/reports/monthly/pdf?year=2026&month=10"));
        await MeasureAsync("Monthly export CSV (2026-10)", 10, () => client.GetAsync("/api/v1/exports/monthly/csv?year=2026&month=10"));
    }
}
