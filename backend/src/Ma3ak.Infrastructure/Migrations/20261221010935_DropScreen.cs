using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ma3ak.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class DropScreen : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "screen",
                table: "profiles");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "screen",
                table: "profiles",
                type: "text",
                nullable: false,
                defaultValue: "");
        }
    }
}
