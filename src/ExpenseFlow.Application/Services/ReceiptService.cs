using System.Security.Cryptography;

namespace ExpenseFlow.Application.Services;

public interface IReceiptService
{
    Task<ReceiptDto> AddAsync(int expenseId, ReceiptUpload upload, CancellationToken ct);
    Task<FileDownload> GetFileAsync(int receiptId, CancellationToken ct);
    Task DeleteAsync(int receiptId, CancellationToken ct);
}

/// <summary>Čekių failai (UC2; R5a, R9, R10, R18, R19).</summary>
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
        await LoadEditableAsync(expenseId, viewer, me.Id, ct); // R1, R10 – prieš skaitant failą

        // R9: dydis – iki 5 MB (tikrinama ir naršyklės nurodytas, ir tikras dydis).
        if (upload.Length <= 0)
        {
            throw new BusinessRuleException("Pasirinkite failą.", "file");
        }

        if (upload.Length > FileSignature.MaxFileSize)
        {
            throw new BusinessRuleException("Failas per didelis – leidžiama iki 5 MB.", "file");
        }

        using var buffer = new MemoryStream();
        await upload.Content.CopyToAsync(buffer, ct);
        if (buffer.Length > FileSignature.MaxFileSize)
        {
            throw new BusinessRuleException("Failas per didelis – leidžiama iki 5 MB.", "file");
        }

        var bytes = buffer.ToArray();

        // R9: tipas – pagal failo turinį, ne pagal plėtinį.
        var type = FileSignature.Detect(bytes)
            ?? throw new BusinessRuleException("Leidžiami tik JPG, PNG ir PDF failai.", "file");

        // R5a: tas pats failas (SHA-256) bet kurioje išlaidoje – draudžiama.
        // Kito darbuotojo išlaidos numeris neatskleidžiamas.
        var hash = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var existing = await db.Receipts.AsNoTracking()
            .Where(r => r.Sha256 == hash)
            .Select(r => new { r.ExpenseId, r.Expense.EmployeeId })
            .FirstOrDefaultAsync(ct);
        if (existing is not null)
        {
            throw new ConflictException(existing.EmployeeId == me.Id
                ? $"Šis čekio failas jau pridėtas prie išlaidos Nr. {existing.ExpenseId}."
                : "Šis čekio failas jau pateiktas kitoje išlaidoje.");
        }

        var storedName = $"{Guid.NewGuid():N}{type.Extension}";

        // Pirmiausia failas, tada DB įrašas; jei DB įrašymas nepavyko – failas ištrinamas.
        using (var content = new MemoryStream(bytes))
        {
            await storage.SaveAsync(storedName, content, ct);
        }

        try
        {
            // Čekis ir audito įrašas su jo Id – vienoje transakcijoje (Id žinomas tik po pirmo įrašymo).
            // Po laikinos klaidos strategija kartoja visą bloką, todėl išlaida kiekvieną kartą užkraunama iš naujo.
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
                expense.AddReceipt(added, me.Id); // R9: ne daugiau kaip 5 failai; R1: atmesta → vėl pateikta
                // Dokumentai – išlaidos dalis: keičiame ir jos eilutę (nauja RowVersion). Vadovas, matęs senus dokumentus, patvirtinti nebegalės (409).
                expense.UpdatedAt = added.UploadedAt;

                await using var transaction = await db.Database.BeginTransactionAsync(ct);
                await db.SaveWithConcurrencyCheckAsync(ct);
                // Audito žurnale – čekio Id, ne failo vardas: vardas gali turėti asmens duomenų (BDAR).
                audit.Add(AuditActions.ReceiptAdded, nameof(Expense), expense.Id.ToString(), $"Čekis Nr. {added.Id}");
                if (before != expense.Status)
                {
                    audit.Add(AuditActions.ExpenseUpdated, nameof(Expense), expense.Id.ToString(),
                        $"{Labels.Of(before)} → {Labels.Of(expense.Status)} (pridėtas čekis)");
                }

                await db.SaveWithConcurrencyCheckAsync(ct);
                await transaction.CommitAsync(ct);
                return added;
            });

            return ToDto(receipt);
        }
        catch (DbUpdateException ex) when (ex is not DbUpdateConcurrencyException)
        {
            // Vienalaikis to paties failo įkėlimas: abu praėjo patikrą, bet unikalus indeksas (SHA-256) sustabdė antrąjį
            await storage.DeleteAsync(storedName, CancellationToken.None);
            throw new ConflictException("Šis čekio failas jau pridėtas.");
        }
        catch
        {
            await storage.DeleteAsync(storedName, CancellationToken.None);
            throw;
        }
    }

    /// <summary>Išlaida su čekiais, kurią naudotojas mato (R10); svetima ar nematoma – „nerasta“.</summary>
    private async Task<Expense> LoadEditableAsync(int expenseId, Viewer viewer, int meId, CancellationToken ct)
    {
        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Išlaida nerasta.");
        expense.EnsureCanBeModifiedBy(meId); // R1
        return expense;
    }

    public async Task<FileDownload> GetFileAsync(int receiptId, CancellationToken ct)
    {
        var viewer = await currentUser.GetViewerAsync(ct);
        var receipt = await db.Receipts.AsNoTracking()
            .Include(r => r.Expense).ThenInclude(e => e.Employee).ThenInclude(emp => emp.Manager)
            .FirstOrDefaultAsync(r => r.Id == receiptId, ct)
            ?? throw new NotFoundException("Čekis nerastas.");

        if (!ExpenseAccess.CanViewReceipts(receipt.Expense, viewer))
        {
            // A1 išlaidas mato, bet čekių failų – ne (R10). Kitiems – „nerasta“, kad neatskleistume, jog įrašas yra.
            if (viewer.IsAdmin)
            {
                throw new ForbiddenException("Administratorius čekių failų neatsisiunčia.");
            }

            throw new NotFoundException("Čekis nerastas.");
        }

        var stream = await storage.OpenReadAsync(receipt.StoredName, ct)
            ?? throw new NotFoundException("Čekio failas nerastas.");

        // Atsisiunčiamo failo plėtinys – pagal patikrintą turinį (saugomo vardo plėtinys), ne pagal naudotojo nurodytą vardą:
        // PDF, įkeltas vardu „cekis.html“, kompiuteryje neturi būti išsaugotas kaip HTML failas (R9).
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
            ?? throw new NotFoundException("Čekis nerastas.");

        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Čekis nerastas.");

        var removed = expense.RemoveReceipt(receiptId, me.Id); // R1, R19
        audit.Add(AuditActions.ReceiptDeleted, nameof(Expense), expense.Id.ToString(), $"Čekis Nr. {removed.Id}"); // be failo vardo (BDAR)
        expense.UpdatedAt = LtTime.UtcNow(time); // nauja išlaidos versija, kaip pridedant
        await db.SaveWithConcurrencyCheckAsync(ct);
        await storage.DeleteAsync(removed.StoredName, ct);
    }

    public static ReceiptDto ToDto(Receipt r) => new(
        r.Id, r.FileName, r.ContentType, r.FileSize, r.UploadedAt,
        r.RecognizedAmount, r.RecognizedDate, r.RecognizedVendor, r.RecognitionStatus);

    /// <summary>Originalus vardas – tik rodymui: be kelio, iki 100 simbolių.</summary>
    private static string SafeFileName(string fileName)
    {
        // Kai kurios naršyklės atsiunčia visą kelią (C:\...\cekis.jpg) – paliekame tik pavadinimą.
        var name = Path.GetFileName(fileName.Replace('\\', '/')).Trim();
        if (name.Length == 0)
        {
            name = "cekis";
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
