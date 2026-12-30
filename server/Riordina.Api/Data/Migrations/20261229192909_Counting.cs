using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Riordina.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class Counting : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "operation",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<string>(type: "text", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    undoes_operation_id = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_operation", x => x.id);
                    table.ForeignKey(
                        name: "FK_operation_operation_undoes_operation_id",
                        column: x => x.undoes_operation_id,
                        principalTable: "operation",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "movement",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    operation_id = table.Column<Guid>(type: "uuid", nullable: false),
                    place = table.Column<string>(type: "text", nullable: false),
                    owned_set_id = table.Column<int>(type: "integer", nullable: true),
                    part_num = table.Column<string>(type: "text", nullable: false),
                    color_id = table.Column<int>(type: "integer", nullable: false),
                    kind = table.Column<string>(type: "text", nullable: false),
                    quantity = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_movement", x => x.id);
                    table.CheckConstraint("ck_movement_kind", "kind IN ('normal', 'spare', 'minifig')");
                    table.CheckConstraint("ck_movement_place", "place IN ('tray', 'bin', 'extra') AND (place = 'bin') = (owned_set_id IS NOT NULL)");
                    table.CheckConstraint("ck_movement_quantity", "quantity <> 0");
                    table.ForeignKey(
                        name: "FK_movement_color_color_id",
                        column: x => x.color_id,
                        principalTable: "color",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_movement_operation_operation_id",
                        column: x => x.operation_id,
                        principalTable: "operation",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_movement_owned_set_owned_set_id",
                        column: x => x.owned_set_id,
                        principalTable: "owned_set",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_movement_part_part_num",
                        column: x => x.part_num,
                        principalTable: "part",
                        principalColumn: "part_num",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_movement_color_id",
                table: "movement",
                column: "color_id");

            migrationBuilder.CreateIndex(
                name: "IX_movement_operation_id",
                table: "movement",
                column: "operation_id");

            migrationBuilder.CreateIndex(
                name: "IX_movement_owned_set_id_part_num_color_id_kind",
                table: "movement",
                columns: new[] { "owned_set_id", "part_num", "color_id", "kind" });

            migrationBuilder.CreateIndex(
                name: "IX_movement_part_num",
                table: "movement",
                column: "part_num");

            migrationBuilder.CreateIndex(
                name: "IX_operation_undoes_operation_id",
                table: "operation",
                column: "undoes_operation_id",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "movement");

            migrationBuilder.DropTable(
                name: "operation");
        }
    }
}
