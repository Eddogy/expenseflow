using ExpenseFlow.Application.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseFlow.Infrastructure.Persistence.Configurations;

// Rules of the employee, vendor and project tables: lengths, uniqueness, relations.
// The main one: those with expenses are NOT DELETED (Restrict), only made inactive, so that old expenses keep their history.

public sealed class EmployeeConfiguration : IEntityTypeConfiguration<Employee>
{
    public void Configure(EntityTypeBuilder<Employee> b)
    {
        b.Property(e => e.FirstName).HasMaxLength(50).IsRequired();
        b.Property(e => e.LastName).HasMaxLength(50).IsRequired();
        b.Property(e => e.Email).HasMaxLength(100).IsRequired();
        // A unique index: the database does not allow two employees with the same email
        b.HasIndex(e => e.Email).IsUnique();
        b.Property(e => e.Phone).HasMaxLength(20);
        b.Property(e => e.Position).HasMaxLength(60);
        b.Property(e => e.Department).HasMaxLength(60);
        b.Property(e => e.Iban).HasMaxLength(34);
        b.Ignore(e => e.FullName); // a calculated property, it is not in the table

        // A manager is another employee of the same table. Restrict: a manager with a team cannot be deleted.
        b.HasOne(e => e.Manager).WithMany().HasForeignKey(e => e.ManagerId).OnDelete(DeleteBehavior.Restrict);

        // The account (Identity). SetNull: when the account is deleted, the employee stays without it.
        b.Property(e => e.IdentityUserId).HasMaxLength(450);
        b.HasOne<IdentityUser>().WithOne().HasForeignKey<Employee>(e => e.IdentityUserId).OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class VendorConfiguration : IEntityTypeConfiguration<Vendor>
{
    public void Configure(EntityTypeBuilder<Vendor> b)
    {
        b.Property(v => v.Name).HasMaxLength(100).IsRequired();
        b.Property(v => v.VatCode).HasMaxLength(14);
        // The same vendor cannot be added twice. Those without a VAT number do not count: they would all be "the same"
        b.HasIndex(v => v.VatCode).IsUnique().HasFilter("[VatCode] <> N''");
        b.Property(v => v.CompanyCode).HasMaxLength(20); // foreign codes are longer than Lithuanian ones (9 digits)
        b.Property(v => v.City).HasMaxLength(50);
    }
}

public sealed class ProjectConfiguration : IEntityTypeConfiguration<Project>
{
    public void Configure(EntityTypeBuilder<Project> b)
    {
        b.Property(p => p.Code).HasMaxLength(20).IsRequired();
        b.HasIndex(p => p.Code).IsUnique();
        b.Property(p => p.Name).HasMaxLength(120).IsRequired();
        b.Property(p => p.ClientName).HasMaxLength(100);
        b.HasOne(p => p.Manager).WithMany().HasForeignKey(p => p.ManagerId).OnDelete(DeleteBehavior.Restrict);
    }
}
