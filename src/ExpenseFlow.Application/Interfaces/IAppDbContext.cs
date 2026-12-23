using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace ExpenseFlow.Application.Interfaces;

/// <summary>
/// Duomenų bazė verslo logikai; įgyvendina Infrastructure (AppDbContext). Servisai LINQ rašo tiesiogiai,
/// be atskirų repository klasių.
/// </summary>
public interface IAppDbContext
{
    DbSet<Employee> Employees { get; }
    DbSet<Vendor> Vendors { get; }
    DbSet<Project> Projects { get; }
    DbSet<Expense> Expenses { get; }
    DbSet<Receipt> Receipts { get; }
    DbSet<Approval> Approvals { get; }
    DbSet<BankTransfer> BankTransfers { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<RefreshToken> RefreshTokens { get; }

    /// <summary>Transakcijos ir vykdymo strategija (laikinų SQL klaidų kartojimas).</summary>
    DatabaseFacade Database { get; }

    /// <summary>
    /// Transakcija „patikrink, tada įrašyk“ atvejams (pvz., dublikatams): SERIALIZABLE neleidžia dviem lygiagrečioms
    /// užklausoms abiem nerasti dublikato ir abiem įrašyti.
    /// </summary>
    Task<IDbContextTransaction> BeginSerializableTransactionAsync(CancellationToken ct = default);

    /// <summary>Kartojant bandymą po laikinos klaidos, nepavykusio bandymo objektai pamirštami (Clear).</summary>
    ChangeTracker ChangeTracker { get; }

    /// <summary>Optimistiniam lygiagretumui: originali versija nustatoma iš kliento atsiųstos.</summary>
    EntityEntry<TEntity> Entry<TEntity>(TEntity entity) where TEntity : class;

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
