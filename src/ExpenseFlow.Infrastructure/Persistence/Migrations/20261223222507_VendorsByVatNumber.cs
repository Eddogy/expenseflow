using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ExpenseFlow.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class VendorsByVatNumber : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Vendors_VatCode",
                table: "Vendors");

            migrationBuilder.AddColumn<DateTime>(
                name: "VatCheckedAt",
                table: "Vendors",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "VatRegistered",
                table: "Vendors",
                type: "bit",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "BuyerNamed",
                table: "Expenses",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_Vendors_VatCode",
                table: "Vendors",
                column: "VatCode",
                unique: true,
                filter: "[VatCode] <> N''");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Vendors_VatCode",
                table: "Vendors");

            migrationBuilder.DropColumn(
                name: "VatCheckedAt",
                table: "Vendors");

            migrationBuilder.DropColumn(
                name: "VatRegistered",
                table: "Vendors");

            migrationBuilder.DropColumn(
                name: "BuyerNamed",
                table: "Expenses");

            migrationBuilder.CreateIndex(
                name: "IX_Vendors_VatCode",
                table: "Vendors",
                column: "VatCode",
                unique: true);
        }
    }
}
