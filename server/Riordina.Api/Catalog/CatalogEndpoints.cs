using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Catalog;

public sealed record SetPreview(string SetNum, string Name, int Year, string? ImageUrl,
    int Expected, int Spares, int Minifigs, int Stickers, int OwnedCopies);

public sealed record SetPreviewResponse(IReadOnlyList<SetPreview> Sets, int NextBinNumber);

public sealed record CatalogStatus(DateTime ImportedAt, int Sets, int Parts);

public sealed record StatusResponse(DateTime StartedAt, bool Database, CatalogStatus? Catalog, int OwnedSets, ImportState Import);

public static partial class CatalogEndpoints
{
    private static readonly DateTime StartedAt = DateTime.UtcNow;

    public static void MapCatalog(this RouteGroupBuilder api)
    {
        api.MapPost("/catalog/import", (CatalogImporter importer) =>
            importer.TryStart() ? Results.Accepted("/api/status", importer.State) : Errors.Conflict("import_running"));

        api.MapGet("/status", async (AppDbContext db, CatalogImporter importer, ILoggerFactory logs, CancellationToken cancel) =>
        {
            try
            {
                var last = await db.CatalogImports.OrderByDescending(i => i.Id)
                    .Select(i => new CatalogStatus(i.FinishedAt, i.Sets, i.Parts)).FirstOrDefaultAsync(cancel);
                var owned = await db.OwnedSets.CountAsync(s => s.RemovedAt == null, cancel);
                return new StatusResponse(StartedAt, true, last, owned, importer.State);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                logs.CreateLogger("Status").LogError(e, "The database does not answer");
                return new StatusResponse(StartedAt, false, null, 0, importer.State);
            }
        });

        api.MapGet("/catalog/sets/{number}", async (string number, AppDbContext db, CancellationToken cancel) =>
        {
            number = number.Trim();
            if (!SetNumber().IsMatch(number)) return Errors.Invalid("invalid_number");

            // "60320" finds 60320-1 and the other variants, "60320-1" only itself.
            var variants = number + "-";
            var sets = await db.CatalogSets
                .Where(s => s.SetNum == number || s.SetNum.StartsWith(variants))
                .Select(s => new SetPreview(s.SetNum, s.Name, s.Year, s.ImageUrl,
                    db.SetParts.Where(p => p.SetNum == s.SetNum && p.Kind == PieceKind.Normal).Sum(p => p.Quantity),
                    db.SetParts.Where(p => p.SetNum == s.SetNum && p.Kind == PieceKind.Spare).Sum(p => p.Quantity),
                    s.NumMinifigs,
                    db.SetParts.Where(p => p.SetNum == s.SetNum && p.Kind == PieceKind.Sticker).Sum(p => p.Quantity),
                    db.OwnedSets.Count(o => o.SetNum == s.SetNum && o.RemovedAt == null)))
                .ToListAsync(cancel);
            if (sets.Count == 0)
                return Errors.NotFound(await db.CatalogSets.AnyAsync(cancel) ? "set_not_found" : "catalog_empty");

            var bins = await db.UsedBinsAsync(cancel);
            return Results.Ok(new SetPreviewResponse(
                [.. sets.OrderBy(s => s.SetNum.Length).ThenBy(s => s.SetNum, StringComparer.Ordinal)], BinNumbers.LowestFree(bins)));
        });
    }

    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9.\-]{0,29}$")]
    private static partial Regex SetNumber();
}
