using System.Security.Cryptography;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Seed.Documents;

/// <summary>
/// Draws the files of demo receipts after the application has started. Seventy documents take a while on a small server,
/// so they are made in the background instead of delaying the start. Files that already exist are left alone,
/// which also repairs a lost or half-filled storage folder.
/// </summary>
public sealed class SampleDocumentWriter(
    IServiceScopeFactory scopes, SampleDocuments documents, ILogger<SampleDocumentWriter> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield(); // let the host finish starting
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var written = await WriteMissingAsync(
                scope.ServiceProvider.GetRequiredService<AppDbContext>(),
                scope.ServiceProvider.GetRequiredService<IReceiptStorage>(), stoppingToken);
            logger.LogInformation("Demo documents created: {Count}.", written);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // The application is stopping; the rest will be created on the next start
        }
        catch (Exception ex)
        {
            // Without pictures the application still works, so it must not stop because of them
            logger.LogError(ex, "Could not create demo documents.");
        }
    }

    public async Task<int> WriteMissingAsync(AppDbContext db, IReceiptStorage storage, CancellationToken ct = default)
    {
        var seed = await SeedData.LoadAsync(ct);
        var receipts = await db.Receipts
            .Include(r => r.Expense).ThenInclude(e => e.Vendor)
            .Where(r => r.StoredName.StartsWith(DbSeeder.StoredNamePrefix))
            .OrderByDescending(r => r.UploadedAt) // the newest are opened first
            .ToListAsync(ct);

        var written = 0;
        foreach (var receipt in receipts)
        {
            ct.ThrowIfCancellationRequested();
            await using (var existing = await storage.OpenReadAsync(receipt.StoredName, ct))
            {
                if (existing is not null)
                {
                    continue;
                }
            }

            if (SaleOf(receipt.Expense, seed) is { } sale)
            {
                await WriteAsync(db, storage, receipt, documents.Create(sale, photoSeed: receipt.Id), ct);
                written++;
            }
        }

        return written;
    }

    private static async Task WriteAsync(AppDbContext db, IReceiptStorage storage, Receipt receipt, SampleFile file, CancellationToken ct)
    {
        await storage.SaveAsync(receipt.StoredName, new MemoryStream(file.Content), ct);

        // Size and hash are known only now. With the hash, a downloaded sample is recognised when it is handed in again (R5a).
        var entry = db.Entry(receipt);
        entry.Property(r => r.FileSize).CurrentValue = file.Content.LongLength;
        entry.Property(r => r.Sha256).CurrentValue = Convert.ToHexStringLower(SHA256.HashData(file.Content));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Somebody deleted the receipt in the meantime
            entry.State = EntityState.Detached;
            await storage.DeleteAsync(receipt.StoredName, ct);
        }
    }

    /// <summary>The purchase behind a demo expense, or null when a user has changed the expense and the lines no longer match.</summary>
    private static SampleSale? SaleOf(Expense expense, SeedData seed)
    {
        var source = seed.Expenses.FirstOrDefault(e => e.Id == expense.Id);
        var vendor = seed.Vendors.FirstOrDefault(v => v.Id == expense.VendorId && v.VatCode == expense.Vendor?.VatCode);
        if (source is null || vendor is null || source.Amount != expense.Amount || source.ReceiptNumber != expense.ReceiptNumber)
        {
            return null;
        }

        return new SampleSale(
            new SampleParty(vendor.Name, vendor.Brand, $"{vendor.Address}, {vendor.City}", vendor.CompanyCode, vendor.VatCode),
            new SampleParty(seed.Company.Name, seed.Company.Name, seed.Company.Address, seed.Company.CompanyCode, seed.Company.VatCode),
            vendor.Logo, source.ReceiptNumber, expense.ExpenseDate.ToDateTime(source.SoldAt ?? TimeOnly.MinValue),
            source.Items, expense.VatRate, expense.DocumentType, expense.BuyerNamed);
    }
}
