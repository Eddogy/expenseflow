using ExpenseFlow.Application.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseFlow.Infrastructure.Persistence.Configurations;

// Katalogų lentelių (darbuotojai, pardavėjai, projektai) taisyklės: laukų ilgiai, unikalumas, ryšiai.
// Svarbiausia: tie, kurie turi išlaidų, NETRINAMI (Restrict) – jie tik deaktyvuojami, kad senos išlaidos neprarastų istorijos.

public sealed class EmployeeConfiguration : IEntityTypeConfiguration<Employee>
{
    public void Configure(EntityTypeBuilder<Employee> b)
    {
        b.Property(e => e.FirstName).HasMaxLength(50).IsRequired();
        b.Property(e => e.LastName).HasMaxLength(50).IsRequired();
        b.Property(e => e.Email).HasMaxLength(100).IsRequired();
        // Unikalus indeksas: dviejų darbuotojų su tuo pačiu el. paštu duomenų bazė neleis
        b.HasIndex(e => e.Email).IsUnique();
        b.Property(e => e.Phone).HasMaxLength(20);
        b.Property(e => e.Position).HasMaxLength(60);
        b.Property(e => e.Department).HasMaxLength(60);
        b.Property(e => e.Iban).HasMaxLength(34);
        b.Ignore(e => e.FullName); // apskaičiuojama savybė, lentelėje jos nėra

        // Vadovas – kitas darbuotojas toje pačioje lentelėje. Restrict: vadovo, kuris turi pavaldinių, ištrinti negalima.
        b.HasOne(e => e.Manager).WithMany().HasForeignKey(e => e.ManagerId).OnDelete(DeleteBehavior.Restrict);

        // Prisijungimo paskyra (Identity). SetNull: ištrynus paskyrą darbuotojas lieka, tik be paskyros.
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
        b.HasIndex(v => v.VatCode).IsUnique(); // PVM kodas unikalus: dviejų tokių pat pardavėjų duomenų bazė neleis
        b.Property(v => v.CompanyCode).HasMaxLength(20); // užsienio šalių kodai ilgesni nei Lietuvos (9 skaitmenys)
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
