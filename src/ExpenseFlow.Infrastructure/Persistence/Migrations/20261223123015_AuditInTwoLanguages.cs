using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpenseFlow.Infrastructure.Persistence.Migrations;

/// <summary>
/// The audit log can be read in both languages: the sentence and its values are stored apart. Names of older actions
/// are changed to the new ones, so that filters find them; their details stay as they were written.
/// </summary>
public partial class AuditInTwoLanguages : Migration
{
    private static readonly (string Old, string New)[] Actions =
    [
        ("Išlaida sukurta", "Expense created"), ("Išlaida pakeista", "Expense changed"), ("Išlaida ištrinta", "Expense deleted"),
        ("Išlaida patvirtinta", "Expense approved"), ("Išlaida atmesta", "Expense rejected"), ("Išlaida apmokėta", "Expense paid"),
        ("Vaidmenys pakeisti", "Roles changed"), ("Paskyra susieta su darbuotoju", "Account linked to an employee"),
        ("IBAN pakeistas", "IBAN changed"), ("Slaptažodis pakeistas", "Password changed"),
        ("Pradėtas slaptažodžio keitimas", "Password reset started"),
        ("Pridėtas dokumentas", "Document added"), ("Pašalintas dokumentas", "Document removed"),
    ];

    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(name: "DetailsArgs", table: "AuditLogs", type: "nvarchar(1000)", maxLength: 1000, nullable: true);
        foreach (var (old, name) in Actions)
        {
            Rename(migrationBuilder, old, name);
        }
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        foreach (var (old, name) in Actions)
        {
            Rename(migrationBuilder, name, old);
        }

        migrationBuilder.DropColumn(name: "DetailsArgs", table: "AuditLogs");
    }

    private static void Rename(MigrationBuilder migrationBuilder, string from, string to) =>
        migrationBuilder.Sql($"UPDATE [AuditLogs] SET [Action] = N'{to}' WHERE [Action] = N'{from}';");
}
