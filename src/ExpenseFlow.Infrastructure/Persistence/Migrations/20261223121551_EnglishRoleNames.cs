using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpenseFlow.Infrastructure.Persistence.Migrations;

/// <summary>
/// Version 3.0 is written in English, so role names are too. Only the names change: who has which role stays the same.
/// </summary>
public partial class EnglishRoleNames : Migration
{
    private static readonly (string Old, string New)[] Roles =
    [
        ("Darbuotojas", "Employee"), ("Vadovas", "Manager"), ("Buhalteris", "Accountant"), ("Administratorius", "Administrator"),
    ];

    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach (var (old, name) in Roles)
        {
            Rename(migrationBuilder, old, name);
        }
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        foreach (var (old, name) in Roles)
        {
            Rename(migrationBuilder, name, old);
        }
    }

    // The stamp changes too: Identity compares it to notice that somebody edited the role meanwhile
    private static void Rename(MigrationBuilder migrationBuilder, string from, string to) =>
        migrationBuilder.Sql(
            $"UPDATE [AspNetRoles] SET [Name] = N'{to}', [NormalizedName] = N'{to.ToUpperInvariant()}', [ConcurrencyStamp] = CONVERT(nvarchar(36), NEWID()) WHERE [Name] = N'{from}';");
}
