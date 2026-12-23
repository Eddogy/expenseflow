using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpenseFlow.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class QuestionsAndReminders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "QuestionAskedAt",
                table: "Expenses",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SubmittedAt",
                table: "Expenses",
                type: "datetime2",
                nullable: true);

            // The expenses that are already here: submitted when created, and a corrected one when it was changed the last time
            migrationBuilder.Sql(
                """
                UPDATE e SET SubmittedAt = CASE
                    WHEN e.Status = 0 AND e.UpdatedAt IS NOT NULL
                        AND EXISTS (SELECT 1 FROM Approvals a WHERE a.ExpenseId = e.Id)
                    THEN e.UpdatedAt ELSE e.CreatedAt END
                FROM Expenses e;
                """);

            migrationBuilder.CreateTable(
                name: "ExpenseMessages",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ExpenseId = table.Column<int>(type: "int", nullable: false),
                    AuthorId = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Text = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    SentAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExpenseMessages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ExpenseMessages_Employees_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "Employees",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ExpenseMessages_Expenses_ExpenseId",
                        column: x => x.ExpenseId,
                        principalTable: "Expenses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ExpenseMessages_AuthorId",
                table: "ExpenseMessages",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_ExpenseMessages_ExpenseId",
                table: "ExpenseMessages",
                column: "ExpenseId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ExpenseMessages");

            migrationBuilder.DropColumn(
                name: "QuestionAskedAt",
                table: "Expenses");

            migrationBuilder.DropColumn(
                name: "SubmittedAt",
                table: "Expenses");
        }
    }
}
