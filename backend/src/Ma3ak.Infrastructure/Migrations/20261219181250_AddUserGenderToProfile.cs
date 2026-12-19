using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ma3ak.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddUserGenderToProfile : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "user_gender",
                table: "profiles",
                type: "text",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "user_gender",
                table: "profiles");
        }
    }
}
