using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// Sample data from db/seed_data.json. Works only with an empty database, in one transaction.
/// The Ids stay as in the JSON, so SET IDENTITY_INSERT ON is used (it works only within one connection).
/// </summary>
public sealed class DbSeeder(AppDbContext db, TimeProvider time, ILogger<DbSeeder> logger)
{
    /// <summary>Marks receipt files that are drawn by <see cref="Documents.SampleDocumentWriter"/>.</summary>
    internal const string StoredNamePrefix = "seed-";

    private const int AccountantSeedId = 5; // the chief accountant: she paid the expenses in the demo data

    public async Task SeedAsync(CancellationToken ct = default)
    {
        if (await db.Employees.AnyAsync(ct))
        {
            logger.LogInformation("The demo data is already loaded.");
            return;
        }

        var original = await SeedData.LoadAsync(ct);
        var today = LtTime.Today(time);
        var data = SeedDates.Shift(original, today);

        // After a temporary error the block runs again, so every attempt must start clean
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
            await SeedTripsAsync(data, ct);
            await SeedReceiptsAsync(data, ct);
            await SeedApprovalsAsync(data, ct);
            await SeedMessagesAsync(data, ct);
            if (transaction is not null)
            {
                await transaction.CommitAsync(ct);
            }
        });

        logger.LogInformation(
            "Demo data loaded: {Employees} employees, {Vendors} vendors, {Projects} projects, {Expenses} expenses, " +
            "{Receipts} documents, {Approvals} decisions. Dates moved by {Days} days.",
            data.Employees.Count, data.Vendors.Count, data.Projects.Count, data.Expenses.Count + data.Trips.Count,
            data.Receipts.Count, data.Approvals.Count, SeedDates.ShiftDays(original, today));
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
                ManagerId = s.ManagerId, // The Ids are known in advance, so the manager is given simply by Id
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Employee>(ct);
    }

    private async Task SeedVendorsAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Vendors)
        {
            var vendor = WithId(new Vendor
            {
                Name = s.Name,
                VatCode = s.VatCode,
                CompanyCode = s.CompanyCode,
                City = s.City,
                Category = s.Category,
                IsActive = s.IsActive,
            }, s.Id);
            vendor.RecordVatCheck(VatRegistration.Registered, time.GetUtcNow().UtcDateTime);
            db.Vendors.Add(vendor);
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
            var vatRate = s.VatRate ?? VatCalculator.DefaultRate(s.Category);
            var details = new ExpenseDetails(
                s.VendorId, s.ProjectId, s.ExpenseDate, s.Amount, vatRate, VatCalculator.FromGross(s.Amount, vatRate),
                s.Category, s.DocumentType, s.Description, s.Participants, s.ReceiptNumber, s.BuyerNamed, s.CompanyCard);

            // Create checks the rules, so bad data would not get in
            var expense = WithId(Expense.Create(s.EmployeeId, details), s.Id);
            expense.CreatedAt = Utc(s.CreatedAt);
            expense.UpdatedAt = s.UpdatedAt is { } updatedAt ? Utc(updatedAt) : null;
            // Corrected after a rejection: it waits again from that moment
            expense.StampSubmission(Utc(s.Status == ExpenseStatus.Submitted && s.UpdatedAt is { } corrected ? corrected : s.CreatedAt));
            db.Expenses.Add(expense);

            SetPast(expense, s.Status, s.PaidAt, s.PaymentReference);
            if (data.Messages.LastOrDefault(m => m.ExpenseId == s.Id && m.Kind != MessageKind.Reminder) is { Kind: MessageKind.Question } open)
            {
                db.Entry(expense).Property(e => e.QuestionAskedAt).CurrentValue = Utc(open.SentAt);
            }
        }

        await SaveWithExplicitIdsAsync<Expense>(ct);
    }

    private async Task SeedTripsAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Trips)
        {
            var rate = PerDiemRates.Find(s.CountryCode)!.Rate;
            var trip = new BusinessTrip(s.CountryCode, s.From, s.LeftAt, s.To, s.BackAt, rate, percent: 100);
            var expense = WithId(Expense.CreateTrip(s.EmployeeId, s.ProjectId, s.Purpose, trip), s.Id);
            expense.CreatedAt = Utc(s.CreatedAt);
            expense.StampSubmission(expense.CreatedAt);
            db.Expenses.Add(expense);
            SetPast(expense, s.Status, s.PaidAt, s.PaymentReference);
        }

        await SaveWithExplicitIdsAsync<Expense>(ct);
    }

    /// <summary>The only exception to "only the methods of Expense change the status": the JSON has the final statuses of the past.</summary>
    private void SetPast(Expense expense, ExpenseStatus status, DateTime? paidAt, string? paymentReference)
    {
        var entry = db.Entry(expense);
        entry.Property(e => e.Status).CurrentValue = status;
        if (paidAt is { } paid)
        {
            entry.Property(e => e.PaidAt).CurrentValue = Utc(paid);
            entry.Property(e => e.PaymentReference).CurrentValue = paymentReference;
            entry.Property(e => e.PaidById).CurrentValue = expense.CompanyCard ? null : AccountantSeedId;
        }
    }

    private async Task SeedReceiptsAsync(SeedData data, CancellationToken ct)
    {
        var expenses = data.Expenses.ToDictionary(e => e.Id);
        var vendors = data.Vendors.ToDictionary(v => v.Id);
        foreach (var s in data.Receipts)
        {
            var expense = expenses[s.ExpenseId];
            var isPhoto = expense.DocumentType == DocumentType.CashReceipt;
            var recognized = s.RecognitionStatus == RecognitionStatus.Recognized;
            db.Receipts.Add(WithId(new Receipt
            {
                ExpenseId = s.ExpenseId,
                // Named the way a phone names photos and sellers name invoices
                FileName = isPhoto ? $"IMG_{s.UploadedAt:yyyyMMdd_HHmmss}.jpg" : $"{expense.ReceiptNumber}.pdf",
                StoredName = $"{StoredNamePrefix}{s.Id}{(isPhoto ? ".jpg" : ".pdf")}",
                ContentType = isPhoto ? "image/jpeg" : "application/pdf",
                UploadedAt = Utc(s.UploadedAt),
                RecognizedAmount = recognized ? expense.Amount : null,
                RecognizedDate = recognized ? expense.ExpenseDate : null,
                RecognizedVendor = recognized ? vendors[expense.VendorId].Name : null,
                RecognitionStatus = s.RecognitionStatus,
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
                Decision = s.Decision,
                Comment = s.Comment,
                DecidedAt = Utc(s.DecidedAt),
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<Approval>(ct);
    }

    private async Task SeedMessagesAsync(SeedData data, CancellationToken ct)
    {
        foreach (var s in data.Messages)
        {
            db.ExpenseMessages.Add(WithId(new ExpenseMessage
            {
                ExpenseId = s.ExpenseId,
                AuthorId = s.AuthorId,
                Kind = s.Kind,
                Text = s.Text,
                SentAt = Utc(s.SentAt),
            }, s.Id));
        }

        await SaveWithExplicitIdsAsync<ExpenseMessage>(ct);
    }

    /// <summary>
    /// Saves entities with the Ids of the JSON: IDENTITY_INSERT is switched on for one table and off after it.
    /// </summary>
    private async Task SaveWithExplicitIdsAsync<TEntity>(CancellationToken ct) where TEntity : Entity
    {
        if (!db.Database.IsRelational())
        {
            await db.SaveChangesAsync(ct);
            return;
        }

        // The table name comes from the EF model and not from a user, so there is no danger of SQL injection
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

    private T WithId<T>(T entity, int id) where T : Entity
    {
        db.Entry(entity).Property(e => e.Id).CurrentValue = id;
        return entity;
    }

    // The database holds only UTC; time in the JSON has no zone, so it is marked as UTC
    private static DateTime Utc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
}
