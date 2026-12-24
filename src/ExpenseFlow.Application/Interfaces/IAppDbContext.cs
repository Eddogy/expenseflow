using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// The database as the business logic sees it; Infrastructure implements it (AppDbContext). The services write LINQ directly,
/// without separate repository classes.
/// </summary>
public interface IAppDbContext
{
    DbSet<Company> Companies { get; }
    DbSet<Employee> Employees { get; }
    DbSet<Vendor> Vendors { get; }
    DbSet<Project> Projects { get; }
    DbSet<Expense> Expenses { get; }
    DbSet<Receipt> Receipts { get; }
    DbSet<Approval> Approvals { get; }
    DbSet<ExpenseMessage> ExpenseMessages { get; }
    DbSet<PaymentOrder> PaymentOrders { get; }
    DbSet<BankTransfer> BankTransfers { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<RefreshToken> RefreshTokens { get; }

    /// <summary>Transactions and the execution strategy (repeating after temporary SQL errors).</summary>
    DatabaseFacade Database { get; }

    /// <summary>
    /// A transaction for "check, then write" (e.g. duplicates): SERIALIZABLE does not let two parallel
    /// requests both find no duplicate and both write.
    /// </summary>
    Task<IDbContextTransaction> BeginSerializableTransactionAsync(CancellationToken ct = default);

    /// <summary>When an attempt is repeated after a temporary error, the objects of the failed one are forgotten (Clear).</summary>
    ChangeTracker ChangeTracker { get; }

    /// <summary>For optimistic concurrency: the original version is the one the client sent.</summary>
    EntityEntry<TEntity> Entry<TEntity>(TEntity entity) where TEntity : class;

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
