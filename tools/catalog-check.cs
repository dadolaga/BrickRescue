#:package CsvHelper@33.1.0
#:property PublishAot=false
#:property InvariantGlobalization=true

// Phase 0: downloads the Rebrickable CSV files, checks their columns and counts the pieces of some sets.
// Usage: dotnet run tools/catalog-check.cs -- 5893 10300 8275

using System.Globalization;
using System.IO.Compression;
using System.Runtime.CompilerServices;
using CsvHelper;

const string BaseUrl = "https://cdn.rebrickable.com/media/downloads/";

// The columns the app relies on. Extra columns are reported but are not an error.
var expectedColumns = new Dictionary<string, string[]>
{
    ["sets"] = ["set_num", "name", "year", "theme_id", "num_parts", "img_url"],
    ["parts"] = ["part_num", "name", "part_cat_id"],
    ["part_categories"] = ["id", "name"],
    ["colors"] = ["id", "name", "rgb", "is_trans"],
    ["inventories"] = ["id", "version", "set_num"],
    ["inventory_parts"] = ["inventory_id", "part_num", "color_id", "quantity", "is_spare", "img_url"],
    ["inventory_minifigs"] = ["inventory_id", "fig_num", "quantity"],
    ["inventory_sets"] = ["inventory_id", "set_num", "quantity"],
    ["part_mappings"] = ["part_num", "ext_system", "ext_id", "is_export_id", "is_import_id"],
    // Only for photo-check.cs: translates the numbers printed in the LEGO instructions.
    ["elements"] = ["element_id", "part_num", "color_id"],
    ["color_mappings"] = ["id", "ext_system", "ext_id", "is_export_id", "is_import_id"],
};

var dataDir = Path.Combine(ScriptDir(), "data");
Directory.CreateDirectory(dataDir);

Console.WriteLine("== Files ==");
using (var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5) })
{
    http.DefaultRequestHeaders.UserAgent.ParseAdd("catalog-check/1.0");
    foreach (var name in expectedColumns.Keys)
        await DownloadAsync(http, name);
}

var columnsOk = true;
foreach (var (name, expected) in expectedColumns)
{
    using var csv = Open(name);
    csv.Read();
    csv.ReadHeader();
    var actual = csv.HeaderRecord!;
    var missing = expected.Except(actual).ToList();
    var extra = actual.Except(expected).ToList();
    columnsOk &= missing.Count == 0;
    Console.WriteLine($"{name,-20} {(missing.Count == 0 ? "ok" : "MISSING " + string.Join(", ", missing))}"
        + (extra.Count > 0 ? $"  (also: {string.Join(", ", extra)})" : ""));
}
if (!columnsOk)
{
    Console.Error.WriteLine("The format of the files has changed: stopping here.");
    return 1;
}

// --- Load ---

var stickerCategories = Rows("part_categories", c => (Id: c["id"]!, Name: c["name"]!))
    .Where(x => x.Name == "Stickers").Select(x => x.Id).ToHashSet();
var parts = Rows("parts", c => (Num: c["part_num"]!, Name: c["name"]!, Category: c["part_cat_id"]!))
    .ToDictionary(p => p.Num);
var sets = Rows("sets", c => (Num: c["set_num"]!, Name: c["name"]!, Year: c["year"]!, NumParts: Int(c["num_parts"]!)))
    .ToDictionary(s => s.Num);
var inventories = Rows("inventories", c => (Id: Int(c["id"]!), Version: Int(c["version"]!), Owner: c["set_num"]!))
    .GroupBy(i => i.Owner)
    .ToDictionary(g => g.Key, g => g.OrderByDescending(i => i.Version).ToList());
var inventoryParts = Rows("inventory_parts", c => (Inventory: Int(c["inventory_id"]!), Part: c["part_num"]!,
        Color: c["color_id"]!, Quantity: Int(c["quantity"]!), Spare: IsTrue(c["is_spare"]!)))
    .ToLookup(x => x.Inventory);
var inventoryMinifigs = Rows("inventory_minifigs", c => (Inventory: Int(c["inventory_id"]!), Owner: c["fig_num"]!, Quantity: Int(c["quantity"]!)))
    .ToLookup(x => x.Inventory);
var inventorySets = Rows("inventory_sets", c => (Inventory: Int(c["inventory_id"]!), Owner: c["set_num"]!, Quantity: Int(c["quantity"]!)))
    .ToLookup(x => x.Inventory);
var brickLinkParts = Rows("part_mappings", c => (Part: c["part_num"]!, System: c["ext_system"]!, Id: c["ext_id"]!, Export: IsTrue(c["is_export_id"]!)))
    .Where(m => m.System == "BL").ToList();
var brickLinkColors = Rows("color_mappings", c => (Color: c["id"]!, System: c["ext_system"]!, Id: c["ext_id"]!, Export: IsTrue(c["is_export_id"]!)))
    .Where(m => m.System == "BL").ToList();

// --- Stickers ---

Console.WriteLine("\n== Stickers ==");
Console.WriteLine($"Category \"Stickers\", id {string.Join(", ", stickerCategories)}: {parts.Values.Count(p => stickerCategories.Contains(p.Category))} parts");
var outside = parts.Values.Where(p => !stickerCategories.Contains(p.Category)
    && p.Name.StartsWith("Sticker", StringComparison.OrdinalIgnoreCase)).ToList();
Console.WriteLine($"Named \"Sticker...\" but in another category: {outside.Count}");
foreach (var p in outside.Take(5)) Console.WriteLine($"  {p.Num}  {p.Name}");

// --- BrickLink codes ---

var exportable = brickLinkParts.Where(m => m.Export).Select(m => m.Part).ToHashSet();
var exportableColors = brickLinkColors.Where(m => m.Export).Select(m => m.Color).ToHashSet();
Console.WriteLine("\n== BrickLink codes ==");
Console.WriteLine($"Part mappings: {brickLinkParts.Count}, color mappings: {brickLinkColors.Count}");
Console.WriteLine($"BrickLink codes that match several Rebrickable parts: {brickLinkParts.GroupBy(m => m.Id).Count(g => g.Select(m => m.Part).Distinct().Count() > 1)}");
Console.WriteLine($"Rebrickable parts with several BrickLink codes to export: {brickLinkParts.Where(m => m.Export).GroupBy(m => m.Part).Count(g => g.Count() > 1)}");
Console.WriteLine($"Rebrickable colors with several BrickLink codes to export: {brickLinkColors.Where(m => m.Export).GroupBy(m => m.Color).Count(g => g.Count() > 1)}");

// --- Chosen sets ---

foreach (var arg in args)
{
    var variants = sets.Values.Where(s => s.Num == arg || s.Num.StartsWith(arg + "-")).OrderBy(s => s.Num).ToList();
    if (variants.Count == 0) Console.WriteLine($"\n== {arg}: NOT FOUND ==");
    foreach (var set in variants)
    {
        Console.WriteLine($"\n== {set.Num} {set.Name} ({set.Year}) ==");
        if (!inventories.TryGetValue(set.Num, out var versions)) { Console.WriteLine("No inventory"); continue; }
        foreach (var version in versions)
        {
            var rows = Expand(version.Id, 1);
            var t = Totals(rows);
            Console.WriteLine($"{(version == versions[0] ? "Used:    " : "Not used:")} version {version.Version}: normal {t.Normal}, spare {t.Spare}, minifig {t.Minifig}, sticker {t.Sticker}. "
                + $"Normal + minifig + sticker = {t.Normal + t.Minifig + t.Sticker}, official {set.NumParts}: "
                + (t.Normal + t.Minifig + t.Sticker == set.NumParts ? "MATCH" : "DIFFERENT"));
        }
        var used = Expand(versions[0].Id, 1).Where(r => r.Kind is "normal" or "minifig" or "spare")
            .Select(r => (r.Part, r.Color)).Distinct().ToList();
        Console.WriteLine($"Different pieces: {used.Count}. Minifigures: {inventoryMinifigs[versions[0].Id].Sum(f => f.Quantity)}. Contained sets: {inventorySets[versions[0].Id].Count()}");
        var noPart = used.Select(u => u.Part).Distinct().Where(p => !exportable.Contains(p)).ToList();
        var noColor = used.Select(u => u.Color).Distinct().Where(c => !exportableColors.Contains(c)).ToList();
        Console.WriteLine($"Without a BrickLink part code: {noPart.Count} {string.Join(", ", noPart.Take(10))}");
        Console.WriteLine($"Without a BrickLink color code: {noColor.Count} {string.Join(", ", noColor)}");
    }
}

// --- All sets, to see whether the counting rule holds in general ---

var checkedSets = 0;
var different = new List<string>();
foreach (var set in sets.Values.Where(s => s.NumParts >= 100 && inventories.ContainsKey(s.Num)))
{
    checkedSets++;
    var t = Totals(Expand(inventories[set.Num][0].Id, 1));
    if (t.Normal + t.Minifig + t.Sticker != set.NumParts) different.Add(set.Num);
}
Console.WriteLine("\n== All sets with at least 100 pieces ==");
Console.WriteLine($"Checked {checkedSets}, total equal to the official one {checkedSets - different.Count}, different {different.Count}");
return 0;

// --- Functions ---

List<(string Part, string Color, string Kind, int Quantity)> Expand(int inventoryId, int multiplier, bool minifig = false, int depth = 0)
{
    var result = new List<(string, string, string, int)>();
    if (depth > 5) throw new InvalidOperationException($"Inventory {inventoryId} is nested too deeply");
    foreach (var row in inventoryParts[inventoryId])
    {
        var kind = row.Spare ? "spare"
            : stickerCategories.Contains(parts[row.Part].Category) ? "sticker"
            : minifig ? "minifig" : "normal";
        result.Add((row.Part, row.Color, kind, row.Quantity * multiplier));
    }
    foreach (var fig in inventoryMinifigs[inventoryId])
        if (inventories.TryGetValue(fig.Owner, out var v))
            result.AddRange(Expand(v[0].Id, multiplier * fig.Quantity, true, depth + 1));
    foreach (var child in inventorySets[inventoryId])
        if (inventories.TryGetValue(child.Owner, out var v))
            result.AddRange(Expand(v[0].Id, multiplier * child.Quantity, minifig, depth + 1));
    return result;
}

static (int Normal, int Spare, int Minifig, int Sticker) Totals(List<(string Part, string Color, string Kind, int Quantity)> rows)
{
    int Sum(string kind) => rows.Where(r => r.Kind == kind).Sum(r => r.Quantity);
    return (Sum("normal"), Sum("spare"), Sum("minifig"), Sum("sticker"));
}

async Task DownloadAsync(HttpClient http, string name)
{
    var path = PathOf(name);
    // Rebrickable updates the files once a day, so there is no point in downloading them more often.
    if (File.Exists(path) && DateTime.UtcNow - File.GetLastWriteTimeUtc(path) < TimeSpan.FromDays(1)) return;
    using var response = await http.GetAsync($"{BaseUrl}{name}.csv.gz", HttpCompletionOption.ResponseHeadersRead);
    response.EnsureSuccessStatusCode();
    var temporary = path + ".tmp";
    await using (var file = File.Create(temporary))
        await response.Content.CopyToAsync(file);
    File.Move(temporary, path, overwrite: true);
    Console.WriteLine($"Downloaded {name} ({new FileInfo(path).Length / 1024} KB)");
    await Task.Delay(500);
}

List<T> Rows<T>(string name, Func<CsvReader, T> map)
{
    using var csv = Open(name);
    csv.Read();
    csv.ReadHeader();
    var rows = new List<T>();
    while (csv.Read()) rows.Add(map(csv));
    return rows;
}

CsvReader Open(string name) => new(new StreamReader(new GZipStream(File.OpenRead(PathOf(name)), CompressionMode.Decompress)), CultureInfo.InvariantCulture);
string PathOf(string name) => Path.Combine(dataDir, name + ".csv.gz");
static int Int(string value) => int.Parse(value, CultureInfo.InvariantCulture);
static bool IsTrue(string value) => value.Equals("true", StringComparison.OrdinalIgnoreCase) || value is "t" or "1";
static string ScriptDir([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;
