using System.Security.Cryptography;

namespace ExpenseFlow.Application.Services;

public interface IReceiptService
{
    Task<ReceiptDto> AddAsync(int expenseId, ReceiptUpload upload, CancellationToken ct);
    Task<FileDownload> GetFileAsync(int receiptId, CancellationToken ct);
    Task DeleteAsync(int receiptId, CancellationToken ct);
}

/// <summary>Document files: who may add, open and remove them, and what is accepted.</summary>
public sealed class ReceiptService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IReceiptStorage storage,
    IAuditLog audit,
    TimeProvider time) : IReceiptService
{
    public async Task<ReceiptDto> AddAsync(int expenseId, ReceiptUpload upload, CancellationToken ct)
    {
        var me = await currentUser.RequireEmployeeAsync(ct);
        var viewer = await currentUser.GetViewerAsync(ct);
        await LoadEditableAsync(expenseId, viewer, me.Id, ct); // the rights first, before reading the file

        // size: up to 5 MB (both the size named by the browser and the real one are checked).
        if (upload.Length <= 0)
        {
            throw new BusinessRuleException("Choose a file.", "file");
        }

        if (upload.Length > FileSignature.MaxFileSize)
        {
            throw new BusinessRuleException("The file is too large. The limit is 5 MB.", "file");
        }

        using var buffer = new MemoryStream();
        await upload.Content.CopyToAsync(buffer, ct);
        if (buffer.Length > FileSignature.MaxFileSize)
        {
            throw new BusinessRuleException("The file is too large. The limit is 5 MB.", "file");
        }

        var bytes = buffer.ToArray();

        // type: by the content of the file, not by its extension.
        var type = FileSignature.Detect(bytes)
            ?? throw new BusinessRuleException("Only JPG, PNG and PDF files can be added.", "file");

        // Where and when the photo was taken is nobody's business; the hash below is of what we really keep
        bytes = PhotoMetadata.Remove(bytes, type.ContentType)
            ?? throw new BusinessRuleException("The photo is damaged or was not uploaded completely. Try again.", "file");

        // the same file (SHA-256) in any expense is not allowed.
        // The number of another employee's expense is not revealed.
        var hash = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var existing = await db.Receipts.AsNoTracking()
            .Where(r => r.Sha256 == hash)
            .Select(r => new { r.ExpenseId, r.Expense.EmployeeId })
            .FirstOrDefaultAsync(ct);
        if (existing is not null)
        {
            throw new ConflictException(existing.EmployeeId == me.Id
                ? new LocalizedText("This file is already added to expense no. {0}.", existing.ExpenseId)
                : "This file is already used in another expense.");
        }

        var storedName = $"{Guid.NewGuid():N}{type.Extension}";

        // First the file, then the database record; if the database fails, the file is deleted.
        using (var content = new MemoryStream(bytes))
        {
            await storage.SaveAsync(storedName, content, ct);
        }

        try
        {
            // The document and the audit entry are saved in one transaction; after a temporary error the block runs again
            var strategy = db.Database.CreateExecutionStrategy();
            var attempt = 0;
            var receipt = await strategy.ExecuteAsync(async () =>
            {
                if (attempt++ > 0)
                {
                    db.ChangeTracker.Clear();
                }

                var expense = await LoadEditableAsync(expenseId, viewer, me.Id, ct);
                var before = expense.Status;
                var added = new Receipt
                {
                    FileName = SafeFileName(upload.FileName),
                    StoredName = storedName,
                    ContentType = type.ContentType,
                    FileSize = bytes.LongLength,
                    Sha256 = hash,
                    UploadedAt = LtTime.UtcNow(time),
                    RecognizedAmount = upload.RecognizedAmount,
                    RecognizedDate = upload.RecognizedDate,
                    RecognizedVendor = Truncate(upload.RecognizedVendor, 100),
                    RecognitionStatus = upload.RecognitionStatus,
                };
                expense.AddReceipt(added, me.Id); // at most 5 files; a rejected expense becomes submitted again
                // The version of the expense changes too: a manager who saw the old documents can no longer approve it (409)
                expense.UpdatedAt = added.UploadedAt;

                await using var transaction = await db.Database.BeginTransactionAsync(ct);
                await db.SaveWithConcurrencyCheckAsync(ct);
                // The audit log has the Id of the document and not the file name, which may contain personal data (GDPR).
                audit.Add(AuditActions.ReceiptAdded, nameof(Expense), expense.Id.ToString(), new("Document no. {0}", added.Id));
                if (before != expense.Status)
                {
                    audit.Add(AuditActions.ExpenseUpdated, nameof(Expense), expense.Id.ToString(),
                        new("{0} → {1} (document added)", before, expense.Status));
                }

                await db.SaveWithConcurrencyCheckAsync(ct);
                await transaction.CommitAsync(ct);
                return added;
            });

            return ToDto(receipt);
        }
        catch (DbUpdateException ex) when (ex is not DbUpdateConcurrencyException)
        {
            // The same file uploaded twice at the same time: both passed the check, but the unique index (SHA-256) stopped the second one
            await storage.DeleteAsync(storedName, CancellationToken.None);
            throw new ConflictException("This file has already been added.");
        }
        catch
        {
            await storage.DeleteAsync(storedName, CancellationToken.None);
            throw;
        }
    }

    /// <summary>An expense with its documents, if the user may see it; otherwise "not found".</summary>
    private async Task<Expense> LoadEditableAsync(int expenseId, Viewer viewer, int meId, CancellationToken ct)
    {
        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Expense not found.");
        expense.EnsureCanBeModifiedBy(meId); // only one's own, and only while it is not approved
        return expense;
    }

    public async Task<FileDownload> GetFileAsync(int receiptId, CancellationToken ct)
    {
        var viewer = await currentUser.GetViewerAsync(ct);
        var receipt = await db.Receipts.AsNoTracking()
            .Include(r => r.Expense).ThenInclude(e => e.Employee).ThenInclude(emp => emp.Manager)
            .FirstOrDefaultAsync(r => r.Id == receiptId, ct)
            ?? throw new NotFoundException("Document not found.");

        if (!ExpenseAccess.CanViewReceipts(receipt.Expense, viewer))
        {
            // The administrator sees expenses but not their files. Others get "not found", so that it is not revealed that the record exists.
            if (viewer.IsAdmin)
            {
                throw new ForbiddenException("Administrators cannot open the documents of expenses.");
            }

            throw new NotFoundException("Document not found.");
        }

        var stream = await storage.OpenReadAsync(receipt.StoredName, ct)
            ?? throw new NotFoundException("The file of the document is missing.");

        // The extension comes from the checked content and not from the name given by the user
        var downloadName = Path.ChangeExtension(receipt.FileName, Path.GetExtension(receipt.StoredName));
        return new FileDownload(stream, receipt.ContentType, downloadName);
    }

    public async Task DeleteAsync(int receiptId, CancellationToken ct)
    {
        var me = await currentUser.RequireEmployeeAsync(ct);
        var viewer = await currentUser.GetViewerAsync(ct);
        var expenseId = await db.Receipts.AsNoTracking()
            .Where(r => r.Id == receiptId)
            .Select(r => (int?)r.ExpenseId)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Document not found.");

        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Document not found.");

        var removed = expense.RemoveReceipt(receiptId, me.Id); // checks the same: one's own and not approved
        audit.Add(AuditActions.ReceiptDeleted, nameof(Expense), expense.Id.ToString(), new("Document no. {0}", removed.Id)); // without the file name: it may have a person's name (GDPR)
        expense.UpdatedAt = LtTime.UtcNow(time); // a new version of the expense, as when adding
        await db.SaveWithConcurrencyCheckAsync(ct);
        await storage.DeleteAsync(removed.StoredName, ct);
    }

    public static ReceiptDto ToDto(Receipt r) => new(
        r.Id, r.FileName, r.ContentType, r.FileSize, r.UploadedAt,
        r.RecognizedAmount, r.RecognizedDate, r.RecognizedVendor, r.RecognitionStatus);

    /// <summary>The original name, only for showing: without a path, up to 100 characters.</summary>
    private static string SafeFileName(string fileName)
    {
        // Some browsers send the whole path (C:\...\receipt.jpg), so only the name is kept.
        var name = Path.GetFileName(fileName.Replace('\\', '/')).Trim();
        if (name.Length == 0)
        {
            name = "document";
        }

        return name.Length > 100 ? name[..100] : name;
    }

    private static string? Truncate(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var text = value.Trim();
        return text.Length > max ? text[..max] : text;
    }
}
