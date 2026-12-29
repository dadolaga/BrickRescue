using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Riordina.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialCatalogAndSets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "catalog_import",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    finished_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    sets = table.Column<int>(type: "integer", nullable: false),
                    parts = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_catalog_import", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "catalog_set",
                columns: table => new
                {
                    set_num = table.Column<string>(type: "text", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    year = table.Column<int>(type: "integer", nullable: false),
                    num_parts = table.Column<int>(type: "integer", nullable: false),
                    num_minifigs = table.Column<int>(type: "integer", nullable: false),
                    image_url = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_catalog_set", x => x.set_num);
                });

            migrationBuilder.CreateTable(
                name: "color",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    rgb = table.Column<string>(type: "text", nullable: false),
                    is_trans = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_color", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "part",
                columns: table => new
                {
                    part_num = table.Column<string>(type: "text", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    category = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_part", x => x.part_num);
                });

            migrationBuilder.CreateTable(
                name: "owned_set",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    set_num = table.Column<string>(type: "text", nullable: false),
                    status = table.Column<string>(type: "text", nullable: false),
                    bin_number = table.Column<int>(type: "integer", nullable: true),
                    has_instructions = table.Column<bool>(type: "boolean", nullable: false),
                    has_stickers = table.Column<bool>(type: "boolean", nullable: false),
                    has_box = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    removed_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_owned_set", x => x.id);
                    table.CheckConstraint("ck_owned_set_bin", "(status = 'to_sort' AND bin_number > 0) OR (status = 'built' AND bin_number IS NULL)");
                    table.ForeignKey(
                        name: "FK_owned_set_catalog_set_set_num",
                        column: x => x.set_num,
                        principalTable: "catalog_set",
                        principalColumn: "set_num",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "color_alias",
                columns: table => new
                {
                    color_id = table.Column<int>(type: "integer", nullable: false),
                    bricklink_color_id = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_color_alias", x => x.color_id);
                    table.ForeignKey(
                        name: "FK_color_alias_color_color_id",
                        column: x => x.color_id,
                        principalTable: "color",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "part_alias",
                columns: table => new
                {
                    bricklink_id = table.Column<string>(type: "text", nullable: false),
                    part_num = table.Column<string>(type: "text", nullable: false),
                    is_export = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_part_alias", x => new { x.bricklink_id, x.part_num });
                    table.ForeignKey(
                        name: "FK_part_alias_part_part_num",
                        column: x => x.part_num,
                        principalTable: "part",
                        principalColumn: "part_num",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "set_part",
                columns: table => new
                {
                    set_num = table.Column<string>(type: "text", nullable: false),
                    part_num = table.Column<string>(type: "text", nullable: false),
                    color_id = table.Column<int>(type: "integer", nullable: false),
                    kind = table.Column<string>(type: "text", nullable: false),
                    quantity = table.Column<int>(type: "integer", nullable: false),
                    image_url = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_set_part", x => new { x.set_num, x.part_num, x.color_id, x.kind });
                    table.CheckConstraint("ck_set_part_kind", "kind IN ('normal', 'spare', 'minifig', 'sticker')");
                    table.CheckConstraint("ck_set_part_quantity", "quantity > 0");
                    table.ForeignKey(
                        name: "FK_set_part_catalog_set_set_num",
                        column: x => x.set_num,
                        principalTable: "catalog_set",
                        principalColumn: "set_num",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_set_part_color_color_id",
                        column: x => x.color_id,
                        principalTable: "color",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_set_part_part_part_num",
                        column: x => x.part_num,
                        principalTable: "part",
                        principalColumn: "part_num",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_owned_set_bin_number",
                table: "owned_set",
                column: "bin_number",
                unique: true,
                filter: "removed_at IS NULL AND status = 'to_sort'");

            migrationBuilder.CreateIndex(
                name: "IX_owned_set_set_num",
                table: "owned_set",
                column: "set_num");

            migrationBuilder.CreateIndex(
                name: "IX_part_alias_part_num",
                table: "part_alias",
                column: "part_num");

            migrationBuilder.CreateIndex(
                name: "IX_set_part_color_id",
                table: "set_part",
                column: "color_id");

            migrationBuilder.CreateIndex(
                name: "IX_set_part_part_num",
                table: "set_part",
                column: "part_num");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "catalog_import");

            migrationBuilder.DropTable(
                name: "color_alias");

            migrationBuilder.DropTable(
                name: "owned_set");

            migrationBuilder.DropTable(
                name: "part_alias");

            migrationBuilder.DropTable(
                name: "set_part");

            migrationBuilder.DropTable(
                name: "catalog_set");

            migrationBuilder.DropTable(
                name: "color");

            migrationBuilder.DropTable(
                name: "part");
        }
    }
}
