using System.Globalization;
using CsvHelper;
using Riordina.Api.Data;
using Riordina.Domain;

namespace Riordina.Api.Catalog;

public sealed record CatalogData(
    List<CatalogSet> Sets,
    List<Part> Parts,
    List<Color> Colors,
    List<PartAlias> PartAliases,
    List<ColorAlias> ColorAliases,
    InventoryCatalog Inventories);

/// <summary>Reads the downloaded files. No database and no network.</summary>
public static class CatalogReader
{
    private const string StickerCategory = "Stickers";
    private const string BrickLink = "BL";
    private const string OtherCategory = "Other";
    private const string UnknownColorRgb = "9BA19D";
    // Rebrickable does not generate all the files at the same moment, so a few rows can point to
    // something not listed yet. More than this means the files are really broken.
    private const int MaxUnlisted = 100;

    public static CatalogData Read(string folder)
    {
        var categories = RebrickableFiles.Read(folder, "part_categories", "id", "name")
            .ToDictionary(r => r["id"]!, r => r["name"]!);
        if (!categories.ContainsValue(StickerCategory))
            throw new InvalidDataException($"The category \"{StickerCategory}\" no longer exists.");

        var parts = RebrickableFiles.Read(folder, "parts", "part_num", "name", "part_cat_id")
            .Select(r => new Part { PartNum = r["part_num"]!, Name = r["name"]!, Category = categories.GetValueOrDefault(r["part_cat_id"]!, OtherCategory) })
            .ToList();
        var colors = RebrickableFiles.Read(folder, "colors", "id", "name", "rgb", "is_trans")
            .Select(r => new Color { Id = Int(r, "id"), Name = r["name"]!, Rgb = r["rgb"]!, IsTrans = Bool(r, "is_trans") })
            .ToList();
        var sets = RebrickableFiles.Read(folder, "sets", "set_num", "name", "year", "num_parts", "img_url")
            .Select(r => new CatalogSet
            {
                SetNum = r["set_num"]!, Name = r["name"]!, Year = Int(r, "year"),
                NumParts = Int(r, "num_parts"), ImageUrl = Optional(r, "img_url"),
            })
            .ToList();

        var partNums = parts.ToDictionary(p => p.PartNum, p => p.PartNum);
        var colorIds = colors.Select(c => c.Id).ToHashSet();
        var partAliases = RebrickableFiles.Read(folder, "part_mappings", "part_num", "ext_system", "ext_id", "is_export_id")
            .Where(r => r["ext_system"] == BrickLink && partNums.ContainsKey(r["part_num"]!))
            .Select(r => new PartAlias { BricklinkId = r["ext_id"]!, PartNum = r["part_num"]!, IsExport = Bool(r, "is_export_id") })
            .DistinctBy(a => (a.BricklinkId, a.PartNum))
            .ToList();
        var colorAliases = RebrickableFiles.Read(folder, "color_mappings", "id", "ext_system", "ext_id", "is_export_id")
            .Where(r => r["ext_system"] == BrickLink && Bool(r, "is_export_id") && colorIds.Contains(Int(r, "id")))
            .Select(r => new ColorAlias { ColorId = Int(r, "id"), BricklinkColorId = Int(r, "ext_id") })
            .DistinctBy(a => a.ColorId)
            .ToList();

        var inventories = new InventoryCatalog(parts.Where(p => p.Category == StickerCategory).Select(p => p.PartNum));
        foreach (var r in RebrickableFiles.Read(folder, "inventories", "id", "version", "set_num"))
            inventories.AddInventory(Int(r, "id"), Int(r, "version"), r["set_num"]!);
        foreach (var r in RebrickableFiles.Read(folder, "inventory_minifigs", "inventory_id", "fig_num", "quantity"))
            inventories.AddMinifig(Int(r, "inventory_id"), new InventoryChild(r["fig_num"]!, Int(r, "quantity")));
        foreach (var r in RebrickableFiles.Read(folder, "inventory_sets", "inventory_id", "set_num", "quantity"))
            inventories.AddSet(Int(r, "inventory_id"), new InventoryChild(r["set_num"]!, Int(r, "quantity")));

        // More than a million rows with few different texts: keeping one copy of each saves a lot of memory.
        var images = new Dictionary<string, string>();
        var unlisted = 0;
        foreach (var r in RebrickableFiles.Read(folder, "inventory_parts", "inventory_id", "part_num", "color_id", "quantity", "is_spare", "img_url"))
        {
            // A part or color not listed yet is kept, so the set does not lose pieces. A later import names it.
            if (!partNums.TryGetValue(r["part_num"]!, out var partNum))
            {
                partNum = r["part_num"]!;
                partNums.Add(partNum, partNum);
                parts.Add(new Part { PartNum = partNum, Name = partNum, Category = OtherCategory });
                CheckUnlisted(++unlisted);
            }
            var colorId = Int(r, "color_id");
            if (colorIds.Add(colorId))
            {
                colors.Add(new Color { Id = colorId, Name = $"Color {colorId}", Rgb = UnknownColorRgb, IsTrans = false });
                CheckUnlisted(++unlisted);
            }
            var image = Optional(r, "img_url");
            if (image is not null && !images.TryAdd(image, image)) image = images[image];
            inventories.AddLine(Int(r, "inventory_id"),
                new InventoryLine(partNum, colorId, Int(r, "quantity"), Bool(r, "is_spare"), image));
        }

        return new CatalogData(sets, parts, colors, partAliases, colorAliases, inventories);
    }

    private static void CheckUnlisted(int count)
    {
        if (count > MaxUnlisted)
            throw new InvalidDataException($"The inventories use more than {MaxUnlisted} parts or colors that are not listed.");
    }

    private static int Int(CsvReader row, string column) => int.Parse(row[column]!, CultureInfo.InvariantCulture);
    private static bool Bool(CsvReader row, string column) => row[column] is "True" or "true" or "t" or "1";
    private static string? Optional(CsvReader row, string column) => string.IsNullOrWhiteSpace(row[column]) ? null : row[column];
}
