using ExpenseFlow.Application.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseFlow.Infrastructure.Persistence.Configurations;

// Rules of the expense tables: lengths, relations, deleting and indexes (for faster queries).

public sealed class ExpenseConfiguration : IEntityTypeConfiguration<Expense>
{
    public void Configure(EntityTypeBuilder<Expense> b)
    {
        b.Property(e => e.Description).HasMaxLength(300).IsRequired();
        b.Property(e => e.Participants).HasMaxLength(300);
        b.Property(e => e.ReceiptNumber).HasMaxLength(30).IsRequired();
        b.Property(e => e.PaymentReference).HasMaxLength(50);
        b.Property(e => e.RowVersion).IsRowVersion(); // optimistic concurrency: SQL Server updates the version itself
        // Worked out in code, not stored
        b.Ignore(e => e.LastApproverId);
        b.Ignore(e => e.OpenTransfer);
        b.Ignore(e => e.IsPerDiem);

        // A part of the expense (it always comes and goes with it), but in its own table: most expenses are not trips
        b.OwnsOne(e => e.Trip, t =>
        {
            t.ToTable("BusinessTrips");
            t.WithOwner().HasForeignKey(x => x.ExpenseId);
            t.HasKey(x => x.ExpenseId);
            t.Property(x => x.CountryCode).HasMaxLength(5).IsUnicode(false);
            t.Ignore(x => x.Days);
            t.Ignore(x => x.DailyRate);
            t.Ignore(x => x.Total);
            t.Ignore(x => x.Lines);
        });

        // Restrict: an employee, vendor or project with expenses cannot be deleted, only made inactive.
        b.HasOne(e => e.Employee).WithMany().HasForeignKey(e => e.EmployeeId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(e => e.Vendor).WithMany().HasForeignKey(e => e.VendorId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(e => e.Project).WithMany().HasForeignKey(e => e.ProjectId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(e => e.PaidBy).WithMany().HasForeignKey(e => e.PaidById).OnDelete(DeleteBehavior.Restrict);

        // Cascade: documents and approvals are deleted with the expense; the lists are private, so EF fills them through the field
        b.HasMany(e => e.Receipts).WithOne(r => r.Expense).HasForeignKey(r => r.ExpenseId).OnDelete(DeleteBehavior.Cascade);
        b.HasMany(e => e.Approvals).WithOne(a => a.Expense).HasForeignKey(a => a.ExpenseId).OnDelete(DeleteBehavior.Cascade);
        // Restrict: a transfer is a money record, so an expense that has one cannot be deleted
        b.HasMany(e => e.Transfers).WithOne(t => t.Expense).HasForeignKey(t => t.ExpenseId).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(e => e.Messages).WithOne(m => m.Expense).HasForeignKey(m => m.ExpenseId).OnDelete(DeleteBehavior.Cascade);
        b.Navigation(e => e.Messages).UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(e => e.Transfers).UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(e => e.Receipts).UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(e => e.Approvals).UsePropertyAccessMode(PropertyAccessMode.Field);

        // Indexes are like the index of a book: without them the database would read the whole table.
        b.HasIndex(e => new { e.VendorId, e.ExpenseDate });   // searching for duplicates
        b.HasIndex(e => new { e.EmployeeId, e.ExpenseDate }); // "My expenses"
        b.HasIndex(e => e.Status);                            // the approval and payment queues
    }
}

public sealed class ReceiptConfiguration : IEntityTypeConfiguration<Receipt>
{
    public void Configure(EntityTypeBuilder<Receipt> b)
    {
        b.Property(r => r.FileName).HasMaxLength(100).IsRequired();
        b.Property(r => r.StoredName).HasMaxLength(100).IsRequired();
        b.Property(r => r.ContentType).HasMaxLength(50).IsRequired();
        // The hash of the file (SHA-256): 64 characters, only letters and digits. Unique, so that the same file is not uploaded twice.
        b.Property(r => r.Sha256).HasMaxLength(64).IsUnicode(false).IsFixedLength();
        b.HasIndex(r => r.Sha256).IsUnique().HasFilter("[Sha256] IS NOT NULL"); // empty hashes (null) are not duplicates
        b.Property(r => r.RecognizedVendor).HasMaxLength(100);
    }
}

public sealed class ApprovalConfiguration : IEntityTypeConfiguration<Approval>
{
    public void Configure(EntityTypeBuilder<Approval> b)
    {
        b.Property(a => a.Comment).HasMaxLength(300);
        b.HasOne(a => a.Approver).WithMany().HasForeignKey(a => a.ApproverId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class ExpenseMessageConfiguration : IEntityTypeConfiguration<ExpenseMessage>
{
    public void Configure(EntityTypeBuilder<ExpenseMessage> b)
    {
        b.Property(m => m.Text).HasMaxLength(ExpenseMessage.MaxLength).IsRequired();
        b.HasOne(m => m.Author).WithMany().HasForeignKey(m => m.AuthorId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class BankTransferConfiguration : IEntityTypeConfiguration<BankTransfer>
{
    public void Configure(EntityTypeBuilder<BankTransfer> b)
    {
        b.Property(t => t.EndToEndId).HasMaxLength(35).IsUnicode(false).IsRequired(); // 35 is the SEPA limit
        b.HasIndex(t => t.EndToEndId).IsUnique();
        b.Property(t => t.BeneficiaryName).HasMaxLength(101).IsRequired();
        b.Property(t => t.BeneficiaryIban).HasMaxLength(34).IsUnicode(false).IsRequired();
        b.Property(t => t.Reference).HasMaxLength(50);
        b.Property(t => t.RejectReason).HasMaxLength(200);
        b.HasOne(t => t.RequestedBy).WithMany().HasForeignKey(t => t.RequestedById).OnDelete(DeleteBehavior.Restrict);

        // The database's own guarantee: at most one transfer per expense that is waiting (0) or accepted (1)
        b.HasIndex(t => t.ExpenseId).IsUnique().HasFilter("[Status] IN (0, 1)");
    }
}

public sealed class PaymentOrderConfiguration : IEntityTypeConfiguration<PaymentOrder>
{
    public void Configure(EntityTypeBuilder<PaymentOrder> b)
    {
        b.Property(o => o.Number).HasMaxLength(24).IsUnicode(false).IsRequired(); // with "-" and an expense number it still fits into the 35 of SEPA
        b.HasIndex(o => o.Number).IsUnique();
        b.Property(o => o.BankPaymentId).HasMaxLength(100).IsUnicode(false);
        b.Property(o => o.ConfirmUrl).HasMaxLength(500);
        b.HasOne(o => o.RequestedBy).WithMany().HasForeignKey(o => o.RequestedById).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(o => o.Transfers).WithOne(t => t.PaymentOrder).HasForeignKey(t => t.PaymentOrderId).OnDelete(DeleteBehavior.Restrict);
        b.Navigation(o => o.Transfers).UsePropertyAccessMode(PropertyAccessMode.Field);
        b.HasIndex(o => o.Status).HasFilter("[Status] IN (0, 1)"); // the open ones are looked for every half a minute
    }
}

// The audit log has no foreign keys on purpose, so that an entry stays even if the user is deleted later.
public sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> b)
    {
        b.HasKey(a => a.Id);
        b.Property(a => a.UserId).HasMaxLength(450);
        b.Property(a => a.Action).HasMaxLength(50).IsRequired();
        b.Property(a => a.EntityType).HasMaxLength(50).IsRequired();
        b.Property(a => a.EntityId).HasMaxLength(50).IsRequired();
        b.Property(a => a.Details).HasMaxLength(1000);
        b.Property(a => a.DetailsArgs).HasMaxLength(1000);
        b.HasIndex(a => a.OccurredAt);
    }
}

// Refresh tokens of the app: the database keeps only the hash of a token and not the token itself.
public sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> b)
    {
        b.Property(t => t.UserId).HasMaxLength(450).IsRequired();
        b.Property(t => t.TokenHash).HasMaxLength(64).IsUnicode(false).IsFixedLength().IsRequired();
        b.HasIndex(t => t.TokenHash).IsUnique();
        b.Property(t => t.ReplacedByHash).HasMaxLength(64).IsUnicode(false).IsFixedLength();
        b.HasOne<IdentityUser>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
