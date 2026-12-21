using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RadioCalico.Web.Migrations
{
    /// <inheritdoc />
    public partial class AddSongVotes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SongVotes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    TrackKey = table.Column<string>(type: "TEXT", maxLength: 300, nullable: false),
                    VoterId = table.Column<string>(type: "TEXT", maxLength: 64, nullable: false),
                    Value = table.Column<short>(type: "INTEGER", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "TEXT", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SongVotes", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SongVotes_TrackKey_VoterId",
                table: "SongVotes",
                columns: new[] { "TrackKey", "VoterId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SongVotes");
        }
    }
}
