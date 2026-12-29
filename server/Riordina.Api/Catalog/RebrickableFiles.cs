using System.Globalization;
using System.IO.Compression;
using CsvHelper;

namespace Riordina.Api.Catalog;

/// <summary>The CSV files published by Rebrickable. See docs/external-services.md.</summary>
public sealed class RebrickableFiles(HttpClient http)
{
    public static readonly string[] Names =
    [
        "sets", "parts", "part_categories", "colors", "inventories", "inventory_parts",
        "inventory_minifigs", "inventory_sets", "part_mappings", "color_mappings",
    ];

    public async Task DownloadAsync(string name, string folder, CancellationToken cancel)
    {
        using var response = await http.GetAsync($"{name}.csv.gz", HttpCompletionOption.ResponseHeadersRead, cancel);
        response.EnsureSuccessStatusCode();
        await using var file = File.Create(PathOf(folder, name));
        await response.Content.CopyToAsync(file, cancel);
    }

    /// <summary>Reads a file one row at a time. A missing column stops the import with a clear error.</summary>
    public static IEnumerable<CsvReader> Read(string folder, string name, params string[] columns)
    {
        using var csv = new CsvReader(
            new StreamReader(new GZipStream(File.OpenRead(PathOf(folder, name)), CompressionMode.Decompress)),
            CultureInfo.InvariantCulture);
        csv.Read();
        csv.ReadHeader();
        var missing = columns.Except(csv.HeaderRecord ?? []).ToList();
        if (missing.Count > 0) throw new InvalidDataException($"{name}.csv has no column {string.Join(", ", missing)}.");
        while (csv.Read()) yield return csv;
    }

    private static string PathOf(string folder, string name) => Path.Combine(folder, name + ".csv.gz");
}
