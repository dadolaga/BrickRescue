using Npgsql;
using NpgsqlTypes;
using Riordina.Api.Data;

namespace Riordina.Api.Catalog;

/// <summary>
/// Saves the catalog in one transaction: if anything fails, the previous one stays as it was.
/// Sets, parts and colors are added or updated, never deleted, because the app data refers to them.
/// </summary>
public static class CatalogWriter
{
    public static async Task SaveAsync(NpgsqlConnection db, CatalogData data, Action<double> progress, CancellationToken cancel)
    {
        await using var transaction = await db.BeginTransactionAsync(cancel);

        await CopyAsync("part", "part_num, name, category", data.Parts, (w, p) =>
        {
            w.Write(p.PartNum); w.Write(p.Name); w.Write(p.Category);
        });
        await CopyAsync("color", "id, name, rgb, is_trans", data.Colors, (w, c) =>
        {
            w.Write(c.Id); w.Write(c.Name); w.Write(c.Rgb); w.Write(c.IsTrans);
        });
        await CopyAsync("part_alias", "bricklink_id, part_num, is_export", data.PartAliases, (w, a) =>
        {
            w.Write(a.BricklinkId); w.Write(a.PartNum); w.Write(a.IsExport);
        });
        await CopyAsync("color_alias", "color_id, bricklink_color_id", data.ColorAliases, (w, a) =>
        {
            w.Write(a.ColorId); w.Write(a.BricklinkColorId);
        });

        await CreateNewTableAsync("set_part");
        await using (var writer = await db.BeginBinaryImportAsync(
            "COPY new_set_part (set_num, part_num, color_id, kind, quantity, image_url) FROM STDIN (FORMAT BINARY)", cancel))
        {
            for (var i = 0; i < data.Sets.Count; i++)
            {
                var set = data.Sets[i];
                var contents = data.Inventories.Expand(set.SetNum);
                set.NumMinifigs = contents.MinifigCount;
                foreach (var (piece, amount) in contents.Pieces)
                {
                    writer.StartRow();
                    writer.Write(set.SetNum);
                    writer.Write(piece.PartNum);
                    writer.Write(piece.ColorId);
                    writer.Write(piece.Kind.ToString().ToLowerInvariant());
                    writer.Write(amount.Quantity);
                    WriteText(writer, amount.ImageUrl);
                }
                if (i % 500 == 0) progress(0.4 * i / data.Sets.Count);
            }
            await writer.CompleteAsync(cancel);
        }
        await CopyAsync("catalog_set", "set_num, name, year, num_parts, num_minifigs, image_url", data.Sets, (w, s) =>
        {
            w.Write(s.SetNum); w.Write(s.Name); w.Write(s.Year); w.Write(s.NumParts); w.Write(s.NumMinifigs); WriteText(w, s.ImageUrl);
        });
        progress(0.45);

        await MergeAsync("part", ["part_num"], ["name", "category"]);
        await MergeAsync("color", ["id"], ["name", "rgb", "is_trans"]);
        await MergeAsync("catalog_set", ["set_num"], ["name", "year", "num_parts", "num_minifigs", "image_url"]);
        await DeleteOldAsync("part_alias", ["bricklink_id", "part_num"]);
        await MergeAsync("part_alias", ["bricklink_id", "part_num"], ["is_export"]);
        await DeleteOldAsync("color_alias", ["color_id"]);
        await MergeAsync("color_alias", ["color_id"], ["bricklink_color_id"]);
        progress(0.5);

        // A set that Rebrickable no longer lists keeps its pieces.
        string[] key = ["set_num", "part_num", "color_id", "kind"];
        await DeleteOldAsync("set_part", key, "EXISTS (SELECT 1 FROM new_catalog_set s WHERE s.set_num = old.set_num)");
        await MergeAsync("set_part", key, ["quantity", "image_url"]);

        await using (var command = new NpgsqlCommand("INSERT INTO catalog_import (finished_at, sets, parts) VALUES (now(), $1, $2)", db))
        {
            command.Parameters.Add(new() { Value = data.Sets.Count });
            command.Parameters.Add(new() { Value = data.Parts.Count });
            await command.ExecuteNonQueryAsync(cancel);
        }
        await transaction.CommitAsync(cancel);
        await ExecuteAsync("ANALYZE part, color, catalog_set, set_part, part_alias");

        async Task CreateNewTableAsync(string table) =>
            await ExecuteAsync($"CREATE TEMP TABLE new_{table} (LIKE {table}) ON COMMIT DROP");

        async Task CopyAsync<T>(string table, string columns, List<T> rows, Action<NpgsqlBinaryImporter, T> write)
        {
            await CreateNewTableAsync(table);
            await using var writer = await db.BeginBinaryImportAsync($"COPY new_{table} ({columns}) FROM STDIN (FORMAT BINARY)", cancel);
            foreach (var row in rows)
            {
                writer.StartRow();
                write(writer, row);
            }
            await writer.CompleteAsync(cancel);
        }

        // Writes only the rows that changed, so repeating the import is quick and creates no duplicates.
        async Task MergeAsync(string table, string[] key, string[] values)
        {
            var columns = string.Join(", ", key.Concat(values));
            await ExecuteAsync($"""
                INSERT INTO {table} AS old ({columns}) SELECT {columns} FROM new_{table}
                ON CONFLICT ({string.Join(", ", key)}) DO UPDATE SET {string.Join(", ", values.Select(v => $"{v} = excluded.{v}"))}
                WHERE ({string.Join(", ", values.Select(v => "old." + v))}) IS DISTINCT FROM ({string.Join(", ", values.Select(v => "excluded." + v))})
                """);
        }

        async Task DeleteOldAsync(string table, string[] key, string condition = "true")
        {
            await ExecuteAsync($"ANALYZE new_{table}");
            await ExecuteAsync($"""
                DELETE FROM {table} old WHERE {condition}
                AND NOT EXISTS (SELECT 1 FROM new_{table} n WHERE {string.Join(" AND ", key.Select(k => $"n.{k} = old.{k}"))})
                """);
        }

        async Task ExecuteAsync(string sql)
        {
            await using var command = new NpgsqlCommand(sql, db) { CommandTimeout = 900 };
            await command.ExecuteNonQueryAsync(cancel);
        }
    }

    private static void WriteText(NpgsqlBinaryImporter writer, string? value)
    {
        if (value is null) writer.WriteNull();
        else writer.Write(value, NpgsqlDbType.Text);
    }
}
