#:package CsvHelper@33.1.0
#:property PublishAot=false
#:property InvariantGlobalization=true
#:property JsonSerializerIsReflectionEnabledByDefault=true

// Phase 0: sends photos of pieces to Brickognize and reports how often the right piece is among the first 3 proposals.
//
// Put the photos in tools/photos. The file name starts with the code of the piece: Rebrickable, BrickLink,
// or the LEGO element number printed in the instructions, such as 383201, which gives piece and color.
// Anything after a space is ignored: "3001.jpg", "3001 red.jpg", "3001 (2).jpg".
//
// Usage: dotnet run tools/photo-check.cs [-- --dry-run] [folder]
//   --dry-run  sends nothing: checks the names and saves the cleaned photos in tools/data/photos-to-send
//
// Run catalog-check.cs first: it downloads the code mappings.
// Brickognize keeps the photos it receives and may publish them. Location, date, phone model and any other
// hidden data are removed before sending, but what is visible in the picture is not.

using System.Diagnostics;
using System.Globalization;
using System.IO.Compression;
using System.Net.Http.Headers;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using CsvHelper;

// By default Brickognize drops proposals with a score below 0.5. Here all of them are needed, to see where the right one is.
const string Endpoint = "https://api.brickognize.com/predict/parts/?top_k_items=10&min_similarity_items=0&predict_color=true&min_similarity_colors=0";

var dryRun = args.Contains("--dry-run");
var dataDir = Path.Combine(ScriptDir(), "data");
var photoDir = args.FirstOrDefault(a => !a.StartsWith("--")) ?? Path.Combine(ScriptDir(), "photos");

if (new[] { "part_mappings", "parts", "elements", "colors" }.Any(f => !File.Exists(Path.Combine(dataDir, f + ".csv.gz"))))
    return Fail("Run tools/catalog-check.cs first: the code mappings are missing.");
if (!Directory.Exists(photoDir))
    return Fail($"Folder not found: {photoDir}");

var all = Directory.GetFiles(photoDir).Order(StringComparer.OrdinalIgnoreCase).ToList();
var photos = all.Where(f => Path.GetExtension(f).ToLowerInvariant() is ".jpg" or ".jpeg").ToList();
foreach (var other in all.Except(photos)) Console.WriteLine($"Ignored, not a JPEG: {Path.GetFileName(other)}");
if (photos.Count == 0) return Fail($"No JPEG photos in {photoDir}");

var knownParts = Read("parts", c => c["part_num"]!).ToHashSet(StringComparer.OrdinalIgnoreCase);
var toRebrickable = Read("part_mappings", c => (Part: c["part_num"]!, System: c["ext_system"]!, Id: c["ext_id"]!))
    .Where(m => m.System == "BL")
    .ToLookup(m => m.Id, m => m.Part, StringComparer.OrdinalIgnoreCase);

var colorNames = Read("colors", c => (Id: c["id"]!, Name: c["name"]!)).ToDictionary(c => c.Id, c => c.Name);
var elements = Read("elements", c => (Id: c["element_id"]!, Part: c["part_num"]!, Color: c["color_id"]!))
    .GroupBy(e => e.Id).ToDictionary(g => g.Key, g => g.First());

using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };
http.DefaultRequestHeaders.UserAgent.ParseAdd("photo-check/1.0");

var results = new List<Result>();
foreach (var photo in photos)
{
    var name = Path.GetFileName(photo);
    var code = Path.GetFileNameWithoutExtension(photo).Split(' ')[0];
    var expectedColor = "";
    if (!knownParts.Contains(code) && !toRebrickable.Contains(code) && elements.TryGetValue(code, out var element))
    {
        code = element.Part;
        expectedColor = colorNames.GetValueOrDefault(element.Color, "");
    }
    if (!knownParts.Contains(code) && !toRebrickable.Contains(code))
    {
        Console.WriteLine($"{name}: skipped, code \"{code}\" is not in the catalog");
        continue;
    }

    byte[] image;
    try { image = Jpeg.RemoveHiddenData(File.ReadAllBytes(photo)); }
    catch (InvalidDataException e) { Console.WriteLine($"{name}: skipped, {e.Message}"); continue; }

    if (dryRun)
    {
        var target = Path.Combine(dataDir, "photos-to-send");
        Directory.CreateDirectory(target);
        File.WriteAllBytes(Path.Combine(target, name), image);
        Console.WriteLine($"{name}: ok, code {code} {expectedColor}, {image.Length / 1024} KB. Not sent");
        continue;
    }

    if (results.Count > 0) await Task.Delay(1000);
    var result = await RecognizeAsync(name, code, image);
    result.ExpectedColor = expectedColor;
    results.Add(result);
    Console.WriteLine(result.Error is { } error
        ? $"{name}: ERROR {error}"
        : $"{name}: {(result.Rank > 0 ? $"right piece at position {result.Rank}" : "right piece NOT FOUND")}, {result.Milliseconds} ms. Proposals: {result.Proposals}. Color: {result.Color}{(expectedColor == "" ? "" : $", expected {expectedColor}")}");
}
if (dryRun || results.Count == 0) return 0;

var answered = results.Where(r => r.Error is null).ToList();
Console.WriteLine($"\nPhotos sent {results.Count}, answered {answered.Count}, errors {results.Count - answered.Count}");
if (answered.Count > 0)
{
    Console.WriteLine($"Right piece first:              {Share(answered.Count(r => r.Rank == 1))}");
    Console.WriteLine($"Right piece in the first 3:     {Share(answered.Count(r => r.Rank is >= 1 and <= 3))}");
    Console.WriteLine($"Right piece in the first 10:    {Share(answered.Count(r => r.Rank > 0))}");
    Console.WriteLine($"Same mold family in the first 3: {Share(answered.Count(r => r.SameFamilyInTop3))}  (right piece or a variant such as 3001a)");
    Console.WriteLine($"Proposed codes without a Rebrickable part: {answered.Sum(r => r.Unmapped)} of {answered.Sum(r => r.ProposalCount)}");
    var times = answered.Select(r => r.Milliseconds).Order().ToList();
    Console.WriteLine($"Time: median {times[times.Count / 2]} ms, longest {times[^1]} ms");
}

var report = Path.Combine(dataDir, "photo-results.csv");
using (var writer = new CsvWriter(new StreamWriter(report), CultureInfo.InvariantCulture))
    writer.WriteRecords(results);
Console.WriteLine($"Details in {report}");
return 0;

string Share(int n) => $"{n} of {answered.Count} ({100 * n / answered.Count}%)";

async Task<Result> RecognizeAsync(string name, string code, byte[] image)
{
    var result = new Result { Photo = name, Code = code };
    var clock = Stopwatch.StartNew();
    try
    {
        using var file = new ByteArrayContent(image);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        // The real file name is not sent.
        using var form = new MultipartFormDataContent { { file, "query_image", "piece.jpg" } };
        using var response = await http.PostAsync(Endpoint, form);
        var body = await response.Content.ReadAsStringAsync();
        result.Milliseconds = clock.ElapsedMilliseconds;
        if (!response.IsSuccessStatusCode)
        {
            result.Error = $"HTTP {(int)response.StatusCode} {body[..Math.Min(body.Length, 200)]}";
            return result;
        }

        using var json = JsonDocument.Parse(body);
        var items = json.RootElement.GetProperty("items").EnumerateArray()
            .Select(i => (Id: i.GetProperty("id").GetString()!, Score: i.GetProperty("score").GetDouble())).ToList();
        for (var i = 0; i < items.Count; i++)
        {
            var codes = Codes(items[i].Id);
            if (codes.Count == 0) result.Unmapped++;
            var right = items[i].Id.Equals(code, StringComparison.OrdinalIgnoreCase) || codes.Contains(code);
            if (right && result.Rank == 0) result.Rank = i + 1;
            if (i < 3 && (right || codes.Append(items[i].Id).Any(c => Family(c) == Family(code)))) result.SameFamilyInTop3 = true;
        }
        result.ProposalCount = items.Count;
        result.Proposals = string.Join(" ", items.Take(3).Select(i => string.Create(CultureInfo.InvariantCulture, $"{i.Id} ({i.Score:0.00})")));
        if (json.RootElement.TryGetProperty("colors", out var colors) && colors.ValueKind == JsonValueKind.Array && colors.GetArrayLength() > 0)
            result.Color = colors[0].GetProperty("name").GetString() ?? "";
    }
    catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException)
    {
        result.Milliseconds = clock.ElapsedMilliseconds;
        result.Error = e.Message;
    }
    return result;
}

// Rebrickable parts for a BrickLink code. Only the mapping file counts: an equal code is not proof.
HashSet<string> Codes(string brickLinkId) => toRebrickable[brickLinkId].ToHashSet(StringComparer.OrdinalIgnoreCase);

// "3001a" and "3001" belong to the same family. Printed parts ("3001pr0001") do not.
static string Family(string code) => code.Length > 1 && char.IsAsciiLetter(code[^1]) && char.IsAsciiDigit(code[^2]) ? code[..^1].ToLowerInvariant() : code.ToLowerInvariant();

List<T> Read<T>(string name, Func<CsvReader, T> map)
{
    using var csv = new CsvReader(new StreamReader(new GZipStream(File.OpenRead(Path.Combine(dataDir, name + ".csv.gz")), CompressionMode.Decompress)), CultureInfo.InvariantCulture);
    csv.Read();
    csv.ReadHeader();
    var rows = new List<T>();
    while (csv.Read()) rows.Add(map(csv));
    return rows;
}

static int Fail(string message) { Console.Error.WriteLine(message); return 1; }
static string ScriptDir([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

class Result
{
    public string Photo { get; set; } = "";
    public string Code { get; set; } = "";
    public int Rank { get; set; }
    public bool SameFamilyInTop3 { get; set; }
    public int ProposalCount { get; set; }
    public int Unmapped { get; set; }
    public string Proposals { get; set; } = "";
    public string Color { get; set; } = "";
    public string ExpectedColor { get; set; } = "";
    public long Milliseconds { get; set; }
    public string? Error { get; set; }
}

static class Jpeg
{
    /// <summary>
    /// Copies only the picture: drops Exif, XMP, comments and whatever follows the image, such as the video
    /// of a "motion photo". Keeps the color profile and the orientation, otherwise the photo would be rotated.
    /// </summary>
    public static byte[] RemoveHiddenData(byte[] data)
    {
        if (data.Length < 4 || data[0] != 0xFF || data[1] != 0xD8) throw new InvalidDataException("not a valid JPEG");
        var body = new MemoryStream();
        var orientation = 1;
        var i = 2;
        while (true)
        {
            if (i + 1 >= data.Length || data[i] != 0xFF) throw new InvalidDataException("damaged JPEG");
            var marker = data[i + 1];
            if (marker == 0xFF) { i++; continue; }
            if (marker == 0xD9) { body.Write([0xFF, 0xD9]); break; }
            if (i + 3 >= data.Length) throw new InvalidDataException("damaged JPEG");
            var end = i + 2 + (data[i + 2] << 8 | data[i + 3]);
            if (end > data.Length) throw new InvalidDataException("damaged JPEG");
            var segment = data.AsSpan(i, end - i);
            var content = segment[4..];

            if (marker == 0xE1 && content.StartsWith("Exif\0\0"u8)) orientation = ReadOrientation(content[6..]);
            var hidden = marker is >= 0xE0 and <= 0xEF or 0xFE;
            var needed = marker is 0xE0 && content.StartsWith("JFIF\0"u8) || marker is 0xEE && content.StartsWith("Adobe"u8)
                || marker is 0xE2 && content.StartsWith("ICC_PROFILE\0"u8);
            if (!hidden || needed) body.Write(segment);
            i = end;

            if (marker != 0xDA) continue;
            // Compressed data: goes on until a marker that is neither an escaped 0xFF nor a restart marker.
            var start = i;
            while (i + 1 < data.Length && !(data[i] == 0xFF && data[i + 1] is not (0x00 or 0xFF or >= 0xD0 and <= 0xD7))) i++;
            if (i + 1 >= data.Length) throw new InvalidDataException("incomplete JPEG");
            body.Write(data, start, i - start);
        }

        var result = new MemoryStream();
        result.Write([0xFF, 0xD8]);
        if (orientation is > 1 and <= 8)
            result.Write([0xFF, 0xE1, 0x00, 0x22, .. "Exif\0\0"u8, .. "MM"u8, 0x00, 0x2A, 0, 0, 0, 8, 0, 1,
                0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte)orientation, 0, 0, 0, 0, 0, 0]);
        body.WriteTo(result);
        return result.ToArray();
    }

    static int ReadOrientation(ReadOnlySpan<byte> tiff)
    {
        if (tiff.Length < 8) return 1;
        var little = tiff[0] == (byte)'I';
        var offset = (long)U32(tiff[4..], little);
        if (offset + 2 > tiff.Length) return 1;
        var count = U16(tiff[(int)offset..], little);
        for (var n = 0; n < count; n++)
        {
            var at = offset + 2 + n * 12;
            if (at + 12 > tiff.Length) return 1;
            var entry = tiff.Slice((int)at, 12);
            if (U16(entry, little) == 0x0112) return U16(entry[8..], little);
        }
        return 1;
    }

    static int U16(ReadOnlySpan<byte> b, bool little) => little ? b[0] | b[1] << 8 : b[0] << 8 | b[1];
    static uint U32(ReadOnlySpan<byte> b, bool little) => little
        ? (uint)(b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24)
        : (uint)(b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]);
}
