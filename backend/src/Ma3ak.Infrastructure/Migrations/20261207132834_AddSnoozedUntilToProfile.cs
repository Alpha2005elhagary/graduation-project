using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ma3ak.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddSnoozedUntilToProfile : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "snoozed_until_json",
                table: "profiles",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "snoozed_until_json",
                table: "profiles");
        }
    }
}
