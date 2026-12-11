using System.Text.Json;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Testiniai duomenys iš db/seed_data.json: ≥ 25 įrašų kiekvienoje pagrindinėje lentelėje. Veikia tik tuščioje duomenų bazėje,
/// todėl antras paleidimas nieko nedubliuoja.
/// • Id lieka tokie pat kaip JSON (dokumentuose minimi numeriai): SQL Server tam reikia SET IDENTITY_INSERT ON,
///   kuris galioja tik toje pačioje jungtyje, todėl viskas daroma vienoje transakcijoje.
/// • Transakcija – „viskas arba nieko“: jei įkėlimas nutrūktų pusiaukelėje, nelieka „pusiau užpildytos“ duomenų bazės.
/// • Naudotojų paskyrų čia nėra (jos bus prisijungimo žingsnyje), o dokumentų failų nėra – įrašai rodo į failus, kurie
///   atsiras įkėlimo žingsnyje.
/// </summary>
public sealed class DbSeeder(AppDbContext db, TimeProvider time, ILogger<DbSeeder> logger)
{
    private const int AccountantSeedId = 5; // vyriausioji buhalterė: pagal duomenis ji pažymėjo išlaidas apmokėtomis

    public async Task SeedAsync(CancellationToken ct = default)
    {
        if (await db.Employees.AnyAsync(ct))
        {
            logger.LogInformation("Testiniai duomenys jau įkelti – praleidžiama.");
            return;
        }

        var original = await LoadAsync(ct);
        var today = LtTime.Today(time);
        var data = SeedDates.Shift(original, today);

        // Strategija (EnableRetryOnFailure) po laikinos klaidos kartoja visą bloką, todėl kiekvienas bandymas turi būti švarus
        var strategy = db.Database.CreateExecutionStrategy();
        var attempt = 0;
        await strategy.ExecuteAsync(async () =>
        {
            if (attempt++ > 0)
            {
                db.ChangeTracker.Clear();
            }

            await using var transaction = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync(ct) : null;
            await SeedEmployeesAsync(data, ct);
            await SeedVendorsAsync(data, ct);
            await SeedProjectsAsync(data, ct);
            await SeedExpensesAsync(data, ct);
            await SeedReceiptsAsync(data, ct);
            await SeedApprovalsAsync(data, ct);
            if (transaction is not null)
            {
                await transaction.CommitAsync(ct);
            }
        });

        logger.LogInformation(
            "Įkelti testiniai duomenys: {Employees} darbuotojai, {Vendors} pardavėjai, {Projects} projektai, {Expenses} išlaidos, " +
            "{Receipts} dokumentai, {Approvals} sprendimai. Datos perstumtos {Days} d.",
            data.Employees.Count, data.Vendors.Count, data.Projects.Count, data.Expenses.Count,
            data.Receipts.Count, data.Approvals.Count, SeedDates.ShiftDays(original, today));
    }

    // JSON failas įdėtas į programą kaip resursas (žr. Infrastructure.csproj), todėl nereikia ieškoti jo kietajame diske
    private static async Task<SeedData> LoadAsync(CancellationToken ct)
    {
        await using var stream = typeof(DbSeeder).Assembly.GetManifestResourceStream("ExpenseFlow.Seed.seed_data.json")
            ?? throw new InvalidOperationException("Resursas seed_data.json nerastas.");
        using var reader = new StreamReader(stream); // StreamReader praleidžia UTF-8 BOM
        var json = await reader.ReadToEndAsync(ct);
        return JsonSerializer.Deserialize<SeedData>(json, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })
            ?? throw new InvalidOperationException("Nepavyko perskaityti seed_data.json.");
    }

    private async Task SeedEmployeesAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Employees)
        {
            db.Employees.Add(WithId(new Employee
            {
                FirstName = s.FirstName,
                LastName = s.LastName,
                Email = s.Email,
                Phone = s.Phone,
                Position = s.Position,
                Department = s.Department,
                Iban = s.Iban,
                HireDate = s.HireDate,
                IsActive = s.IsActive,
                ManagerId = s.ManagerId, // Id žinomi iš anksto, todėl vadovą nurodome tiesiog Id
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Employee>(ct);
    }

    private async Task SeedVendorsAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Vendors)
        {
            db.Vendors.Add(WithId(new Vendor
            {
                Name = s.Name,
                VatCode = s.VatCode,
                CompanyCode = s.CompanyCode,
                City = s.City,
                Category = (ExpenseCategory)s.Category,
                IsActive = s.IsActive,
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Vendor>(ct);
    }

    private async Task SeedProjectsAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Projects)
        {
            db.Projects.Add(WithId(new Project
            {
                Code = s.Code,
                Name = s.Name,
                ClientName = s.ClientName,
                BudgetLimit = s.BudgetLimit,
                StartDate = s.StartDate,
                EndDate = s.EndDate,
                IsActive = s.IsActive,
                ManagerId = s.ManagerId,
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Project>(ct);
    }

    private async Task SeedExpensesAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Expenses)
        {
            // Jei JSON nenurodo, tarifas parenkamas pagal kategoriją, o dokumentas pagal sumą; PVM perskaičiuojamas
            var category = (ExpenseCategory)s.Category;
            var vatRate = s.VatRate ?? VatCalculator.DefaultRate(category);
            var documentType = s.DocumentType is { } type
                ? (DocumentType)type
                : s.Amount <= 100m ? DocumentType.KasosKvitas : DocumentType.PvmSaskaitaFaktura;
            var details = new ExpenseDetails(
                s.VendorId, s.ProjectId, s.ExpenseDate, s.Amount, vatRate, VatCalculator.FromGross(s.Amount, vatRate),
                category, documentType, s.Description, s.Participants, s.ReceiptNumber);

            // Create pati patikrina sumą, aprašymą ir kitas taisykles: blogų duomenų neįleistų
            var expense = WithId(Expense.Create(s.EmployeeId, details), s.Id);
            expense.CreatedAt = Utc(s.CreatedAt);
            expense.UpdatedAt = s.UpdatedAt is { } updatedAt ? Utc(updatedAt) : null;
            db.Expenses.Add(expense);

            // Vienintelė išimtis iš taisyklės „būseną keičia tik Expense metodai“: JSON jau turi galutines istorines būsenas
            var entry = db.Entry(expense);
            entry.Property(e => e.Status).CurrentValue = (ExpenseStatus)s.Status;
            if (s.PaidAt is { } paidAt)
            {
                entry.Property(e => e.PaidAt).CurrentValue = Utc(paidAt);
                entry.Property(e => e.PaymentReference).CurrentValue = s.PaymentReference;
                entry.Property(e => e.PaidById).CurrentValue = AccountantSeedId;
            }
        }

        await SaveWithExplicitIdsAsync<Expense>(ct);
    }

    private async Task SeedReceiptsAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Receipts)
        {
            db.Receipts.Add(WithId(new Receipt
            {
                ExpenseId = s.ExpenseId,
                FileName = s.FileName,
                StoredName = $"seed-{s.Id}.jpg", // tikras failas atsiras įkėlimo žingsnyje
                ContentType = "image/jpeg",
                FileSize = s.FileSize,
                Sha256 = null,
                UploadedAt = Utc(s.UploadedAt),
                RecognizedAmount = s.RecognizedAmount,
                RecognizedDate = s.RecognizedDate,
                RecognizedVendor = s.RecognizedVendor,
                RecognitionStatus = (RecognitionStatus)s.RecognitionStatus,
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Receipt>(ct);
    }

    private async Task SeedApprovalsAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Approvals)
        {
            db.Approvals.Add(WithId(new Approval
            {
                ExpenseId = s.ExpenseId,
                ApproverId = s.ApproverId,
                Decision = (ApprovalDecision)s.Decision,
                Comment = s.Comment,
                DecidedAt = Utc(s.DecidedAt),
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Approval>(ct);
    }

    /// <summary>
    /// Išsaugo pridėtas esybes su JSON Id. SQL Server identity stulpeliui tam reikia IDENTITY_INSERT ON; jis galioja tik
    /// toje pačioje jungtyje ir tik vienai lentelei vienu metu, todėl po kiekvienos lentelės jį išjungiame.
    /// Testuose naudojama duomenų bazė atmintyje, kuriai to nereikia.
    /// </summary>
    private async Task SaveWithExplicitIdsAsync<TEntity>(CancellationToken ct) where TEntity : Entity
    {
        if (!db.Database.IsRelational())
        {
            await db.SaveChangesAsync(ct);
            return;
        }

        // Lentelės pavadinimą duoda pats EF modelis (ne naudotojas), todėl SQL įterpimo pavojaus nėra;
        // parametru lentelės pavadinimo SQL neleidžia perduoti, todėl analizatoriaus įspėjimas čia išjungtas
#pragma warning disable EF1002
        var table = $"[{db.Model.FindEntityType(typeof(TEntity))!.GetTableName()}]";
        await db.Database.ExecuteSqlRawAsync($"SET IDENTITY_INSERT {table} ON", ct);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        finally
        {
            await db.Database.ExecuteSqlRawAsync($"SET IDENTITY_INSERT {table} OFF", CancellationToken.None);
        }
#pragma warning restore EF1002
    }

    // Id nustatomas prieš pridedant: EF mato ne numatytąją rakto reikšmę ir jos pats negeneruoja
    private T WithId<T>(T entity, int id) where T : Entity
    {
        db.Entry(entity).Property(e => e.Id).CurrentValue = id;
        return entity;
    }

    // Duomenų bazėje laikas – tik UTC; JSON laikas neturi juostos, todėl pažymime kaip UTC
    private static DateTime Utc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
}
