using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Riordina.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class People : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "person_id",
                table: "operation",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "person",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    name = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_person", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "search_claim",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    person_id = table.Column<int>(type: "integer", nullable: false),
                    part_num = table.Column<string>(type: "text", nullable: false),
                    color_id = table.Column<int>(type: "integer", nullable: false),
                    owned_set_id = table.Column<int>(type: "integer", nullable: true),
                    expires_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_search_claim", x => x.id);
                    table.ForeignKey(
                        name: "FK_search_claim_color_color_id",
                        column: x => x.color_id,
                        principalTable: "color",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_search_claim_owned_set_owned_set_id",
                        column: x => x.owned_set_id,
                        principalTable: "owned_set",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_search_claim_part_part_num",
                        column: x => x.part_num,
                        principalTable: "part",
                        principalColumn: "part_num",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_search_claim_person_person_id",
                        column: x => x.person_id,
                        principalTable: "person",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_operation_person_id",
                table: "operation",
                column: "person_id");

            migrationBuilder.CreateIndex(
                name: "IX_person_name",
                table: "person",
                column: "name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_search_claim_color_id",
                table: "search_claim",
                column: "color_id");

            migrationBuilder.CreateIndex(
                name: "IX_search_claim_owned_set_id",
                table: "search_claim",
                column: "owned_set_id");

            migrationBuilder.CreateIndex(
                name: "IX_search_claim_part_num",
                table: "search_claim",
                column: "part_num");

            migrationBuilder.CreateIndex(
                name: "IX_search_claim_person_id_part_num_color_id_owned_set_id",
                table: "search_claim",
                columns: new[] { "person_id", "part_num", "color_id", "owned_set_id" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);

            migrationBuilder.AddForeignKey(
                name: "FK_operation_person_person_id",
                table: "operation",
                column: "person_id",
                principalTable: "person",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_operation_person_person_id",
                table: "operation");

            migrationBuilder.DropTable(
                name: "search_claim");

            migrationBuilder.DropTable(
                name: "person");

            migrationBuilder.DropIndex(
                name: "IX_operation_person_id",
                table: "operation");

            migrationBuilder.DropColumn(
                name: "person_id",
                table: "operation");
        }
    }
}
