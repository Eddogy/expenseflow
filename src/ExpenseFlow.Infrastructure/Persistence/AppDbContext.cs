using System.Data;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace ExpenseFlow.Infrastructure.Persistence;

/// <summary>
/// EF Core duomenų bazės kontekstas: tiltas tarp C# klasių ir lentelių. Paveldi IdentityDbContext (paveldėjimas) – tai
/// DbContext su paruoštomis prisijungimo lentelėmis (AspNetUsers ir kt.), todėl vėliau jų nereikės pridėti migracija.
/// Įgyvendina IAppDbContext: Application mato tik sąsają, o ne šią klasę.
/// </summary>
public class AppDbContext(DbContextOptions<AppDbContext> options, TimeProvider time)
    : IdentityDbContext<IdentityUser>(options), IAppDbContext
{
    // Set<T>() – paprasčiausias būdas gauti lentelę; „=>“ reiškia, kad jį kiekvieną kartą klausiame iš naujo
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<Vendor> Vendors => Set<Vendor>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<Receipt> Receipts => Set<Receipt>();
    public DbSet<Approval> Approvals => Set<Approval>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder); // pirma Identity lentelės, tada mūsų
        // Randa ir pritaiko visas lentelių konfigūracijas (IEntityTypeConfiguration) aplanke Configurations
        builder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }

    // Bendros taisyklės visoms lentelėms vienoje vietoje
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Pinigai – decimal(18,2): 16 skaitmenų prieš kablelį ir 2 po jo
        configurationBuilder.Properties<decimal>().HavePrecision(18, 2);
        // Laikas DB'je – UTC (žr. UtcDateTimeConverter)
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<UtcDateTimeConverter>();
    }

    /// <summary>
    /// SQL Server: SERIALIZABLE – dublikato paieška užrakina rakto intervalą iki įrašymo; antra lygiagreti užklausa
    /// gauna aklavietę (deadlock), kurią vykdymo strategija pakartoja, ir antrą kartą dublikatą jau randa.
    /// Testų duomenų bazė atmintyje izoliacijos lygių nepalaiko – ten paprasta transakcija.
    /// </summary>
    public Task<IDbContextTransaction> BeginSerializableTransactionAsync(CancellationToken ct = default) =>
        Database.IsRelational()
            ? Database.BeginTransactionAsync(IsolationLevel.Serializable, ct)
            : Database.BeginTransactionAsync(ct);

    // Prieš kiekvieną išsaugojimą įrašome sukūrimo ir keitimo laiką (UTC), kad niekas jo „nepamirštų“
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
        }
    }
}
