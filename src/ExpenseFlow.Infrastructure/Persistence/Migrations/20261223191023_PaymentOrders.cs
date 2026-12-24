using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpenseFlow.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PaymentOrders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_BankTransfers_ExpenseId",
                table: "BankTransfers");

            migrationBuilder.AddColumn<int>(
                name: "PaymentOrderId",
                table: "BankTransfers",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "PaymentOrders",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Number = table.Column<string>(type: "varchar(24)", unicode: false, maxLength: 24, nullable: false),
                    Channel = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    BankPaymentId = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: true),
                    ConfirmUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RequestedById = table.Column<int>(type: "int", nullable: false),
                    RequestedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    FinishedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PaymentOrders", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PaymentOrders_Employees_RequestedById",
                        column: x => x.RequestedById,
                        principalTable: "Employees",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BankTransfers_ExpenseId",
                table: "BankTransfers",
                column: "ExpenseId",
                unique: true,
                filter: "[Status] IN (0, 1)");

            migrationBuilder.CreateIndex(
                name: "IX_BankTransfers_PaymentOrderId",
                table: "BankTransfers",
                column: "PaymentOrderId");

            migrationBuilder.CreateIndex(
                name: "IX_PaymentOrders_Number",
                table: "PaymentOrders",
                column: "Number",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PaymentOrders_RequestedById",
                table: "PaymentOrders",
                column: "RequestedById");

            migrationBuilder.CreateIndex(
                name: "IX_PaymentOrders_Status",
                table: "PaymentOrders",
                column: "Status",
                filter: "[Status] IN (0, 1)");

            migrationBuilder.AddForeignKey(
                name: "FK_BankTransfers_PaymentOrders_PaymentOrderId",
                table: "BankTransfers",
                column: "PaymentOrderId",
                principalTable: "PaymentOrders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_BankTransfers_PaymentOrders_PaymentOrderId",
                table: "BankTransfers");

            migrationBuilder.DropTable(
                name: "PaymentOrders");

            migrationBuilder.DropIndex(
                name: "IX_BankTransfers_ExpenseId",
                table: "BankTransfers");

            migrationBuilder.DropIndex(
                name: "IX_BankTransfers_PaymentOrderId",
                table: "BankTransfers");

            migrationBuilder.DropColumn(
                name: "PaymentOrderId",
                table: "BankTransfers");

            migrationBuilder.CreateIndex(
                name: "IX_BankTransfers_ExpenseId",
                table: "BankTransfers",
                column: "ExpenseId",
                unique: true,
                filter: "[Status] <> 2");
        }
    }
}
