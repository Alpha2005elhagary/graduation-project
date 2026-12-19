using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ma3ak.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCoachProfileAndLearnedFacts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "coach_profile_json",
                table: "profiles",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "learned_facts_json",
                table: "profiles",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "coach_profile_json",
                table: "profiles");

            migrationBuilder.DropColumn(
                name: "learned_facts_json",
                table: "profiles");
        }
    }
}
