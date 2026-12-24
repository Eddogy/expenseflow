using System.Data;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace ExpenseFlow.Infrastructure.Persistence;

/// <summary>
/// The EF Core database context: a bridge between C# classes and tables. It inherits IdentityDbContext, which is
/// a DbContext with ready tables for accounts (AspNetUsers and others).
/// It implements IAppDbContext: Application sees only the interface and not this class.
/// </summary>
public class AppDbContext(DbContextOptions<AppDbContext> options, TimeProvider time)
    : IdentityDbContext<IdentityUser>(options), IAppDbContext
{
    public DbSet<Company> Companies => Set<Company>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<Vendor> Vendors => Set<Vendor>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<Receipt> Receipts => Set<Receipt>();
    public DbSet<Approval> Approvals => Set<Approval>();
    public DbSet<ExpenseMessage> ExpenseMessages => Set<ExpenseMessage>();
    public DbSet<PaymentOrder> PaymentOrders => Set<PaymentOrder>();
    public DbSet<BankTransfer> BankTransfers => Set<BankTransfer>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder); // first the tables of Identity, then ours
        // Finds and applies all table configurations (IEntityTypeConfiguration) in the Configurations folder
        builder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }

    // Rules shared by all tables in one place
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Money is decimal(18,2): 16 digits before the point and 2 after it
        configurationBuilder.Properties<decimal>().HavePrecision(18, 2);
        // Time in the database is UTC (see UtcDateTimeConverter)
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<UtcDateTimeConverter>();
    }

    /// <summary>
    /// SQL Server: with SERIALIZABLE the search for a duplicate locks the range of keys until the record is written; a parallel
    /// request gets a deadlock, the execution strategy repeats it, and the second time it finds the duplicate.
    /// The in-memory test database has no isolation levels, so it gets a plain transaction.
    /// </summary>
    public Task<IDbContextTransaction> BeginSerializableTransactionAsync(CancellationToken ct = default) =>
        Database.IsRelational()
            ? Database.BeginTransactionAsync(IsolationLevel.Serializable, ct)
            : Database.BeginTransactionAsync(ct);

    // Before every save the time of creation and change (UTC) is written, so that nobody can forget it
    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        StampTimes();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        StampTimes();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    private void StampTimes()
    {
        var now = time.GetUtcNow().UtcDateTime;
        foreach (var entry in ChangeTracker.Entries<AuditableEntity>())
        {
            if (entry.State == EntityState.Added && entry.Entity.CreatedAt == default)
            {
                entry.Entity.CreatedAt = now;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = now;
            }

            if (entry is { Entity: Expense expense, State: EntityState.Added or EntityState.Modified })
            {
                expense.StampSubmission(entry.State == EntityState.Added ? expense.CreatedAt : now);
            }
        }
    }
}
