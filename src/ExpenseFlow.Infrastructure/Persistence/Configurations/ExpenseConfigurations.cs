using ExpenseFlow.Application.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseFlow.Infrastructure.Persistence.Configurations;

// Išlaidų lentelių taisyklės: laukų ilgiai, ryšiai, trynimo elgsena ir indeksai (greitesnėms užklausoms).

public sealed class ExpenseConfiguration : IEntityTypeConfiguration<Expense>
{
    public void Configure(EntityTypeBuilder<Expense> b)
    {
        b.Property(e => e.Description).HasMaxLength(300).IsRequired();
        b.Property(e => e.Participants).HasMaxLength(300);
        b.Property(e => e.ReceiptNumber).HasMaxLength(30).IsRequired();
        b.Property(e => e.PaymentReference).HasMaxLength(50);
        b.Property(e => e.RowVersion).IsRowVersion(); // optimistinis lygiagretumas: SQL Server pats atnaujina versiją
        // Worked out in code, not stored
        b.Ignore(e => e.LastApproverId);
        b.Ignore(e => e.OpenTransfer);

        // Restrict: darbuotojo, pardavėjo ar projekto, kuris turi išlaidų, ištrinti negalima – tik deaktyvuoti.
        b.HasOne(e => e.Employee).WithMany().HasForeignKey(e => e.EmployeeId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(e => e.Vendor).WithMany().HasForeignKey(e => e.VendorId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(e => e.Project).WithMany().HasForeignKey(e => e.ProjectId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(e => e.PaidBy).WithMany().HasForeignKey(e => e.PaidById).OnDelete(DeleteBehavior.Restrict);

        // Cascade: su išlaida trinami jos dokumentai ir tvirtinimai; sąrašai privatūs – EF pildo per lauką
        b.HasMany(e => e.Receipts).WithOne(r => r.Expense).HasForeignKey(r => r.ExpenseId).OnDelete(DeleteBehavior.Cascade);
        b.HasMany(e => e.Approvals).WithOne(a => a.Expense).HasForeignKey(a => a.ExpenseId).OnDelete(DeleteBehavior.Cascade);
        // Restrict: a transfer is a money record, so an expense that has one cannot be deleted
        b.HasMany(e => e.Transfers).WithOne(t => t.Expense).HasForeignKey(t => t.ExpenseId).OnDelete(DeleteBehavior.Restrict);
        b.Navigation(e => e.Transfers).UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(e => e.Receipts).UsePropertyAccessMode(PropertyAccessMode.Field);
        b.Navigation(e => e.Approvals).UsePropertyAccessMode(PropertyAccessMode.Field);

        // Indeksai – kaip knygos turinys: be jų duomenų bazė skaitytų visą lentelę.
        b.HasIndex(e => new { e.VendorId, e.ExpenseDate });   // dublikatų paieška
        b.HasIndex(e => new { e.EmployeeId, e.ExpenseDate }); // „Mano išlaidos“
        b.HasIndex(e => e.Status);                            // tvirtinimo ir apmokėjimo eilės
    }
}

public sealed class ReceiptConfiguration : IEntityTypeConfiguration<Receipt>
{
    public void Configure(EntityTypeBuilder<Receipt> b)
    {
        b.Property(r => r.FileName).HasMaxLength(100).IsRequired();
        b.Property(r => r.StoredName).HasMaxLength(100).IsRequired();
        b.Property(r => r.ContentType).HasMaxLength(50).IsRequired();
        // Failo maiša (SHA-256): 64 simboliai, tik raidės ir skaičiai. Unikali, kad to paties failo neįkeltų du kartus.
        b.Property(r => r.Sha256).HasMaxLength(64).IsUnicode(false).IsFixedLength();
        b.HasIndex(r => r.Sha256).IsUnique().HasFilter("[Sha256] IS NOT NULL"); // tuščios maišos (null) nesidubliuoja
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

        // The database's own guarantee: at most one transfer per expense that is waiting or accepted (2 = Rejected)
        b.HasIndex(t => t.ExpenseId).IsUnique().HasFilter("[Status] <> 2");
    }
}

// Audito žurnalas: išorinių raktų tyčia nėra, kad įrašas išliktų, net jei naudotojas vėliau ištrinamas.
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
        b.HasIndex(a => a.OccurredAt);
    }
}

// Atnaujinimo žetonai programėlei: DB saugoma tik žetono maiša (hash), o ne pats žetonas.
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
