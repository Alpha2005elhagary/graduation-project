using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ma3ak.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class SyncGaps : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "screen",
                table: "profiles",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "habit_key",
                table: "notifications",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "selected",
                table: "habit_proofs",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "screen",
                table: "profiles");

            migrationBuilder.DropColumn(
                name: "habit_key",
                table: "notifications");

            migrationBuilder.DropColumn(
                name: "selected",
                table: "habit_proofs");
        }
    }
}
