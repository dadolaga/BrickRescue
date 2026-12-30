using Microsoft.EntityFrameworkCore;
using Riordina.Api.Counting;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Sorting;

/// <summary>A piece of the sets to be sorted. The numbers are those of <see cref="PieceState"/>.</summary>
public sealed record PartDto(string PartNum, string Name, string Category, int ColorId, string? ImageUrl, int Missing, int Spares, int Minifigs, int Tray);

/// <param name="Similar">Colors easily mixed up with this one, closest first.</param>
public sealed record PartColorDto(int Id, string Name, string Rgb, bool IsTrans, IReadOnlyList<int> Similar);

public sealed record PartList(long Revision, IReadOnlyList<PartDto> Pieces, IReadOnlyList<PartColorDto> Colors);

public sealed record PlacementRequest(Guid RequestId, int PersonId, string? PartNum, int ColorId, IReadOnlyList<AllocationDto>? Allocations);

public static class SortingEndpoints
{
    private const int LastActions = 30;

    public static void MapSorting(this RouteGroupBuilder api)
    {
        // The pieces of all the sets to be sorted. Loaded once, then filtered in the browser.
        api.MapGet("/parts", async (AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            var revision = live.Current;
            var needs = await db.NeedsAsync(null, cancel);
            var infos = (await db.SetParts
                .Where(p => p.Kind != PieceKind.Sticker && db.OwnedSets.Any(s => s.SetNum == p.SetNum && s.RemovedAt == null && s.Status == SetStatus.ToSort))
                .Select(p => new { p.PartNum, p.ColorId, p.Part!.Name, p.Part.Category, p.ImageUrl })
                .Distinct().ToListAsync(cancel))
                .ToLookup(p => new PieceId(p.PartNum, p.ColorId));
            // A set may have been added between the two queries: it comes with the next request.
            var pieces = needs.Pieces.Where(infos.Contains).Select(id =>
            {
                var info = infos[id].OrderBy(p => p.ImageUrl == null).ThenBy(p => p.ImageUrl, StringComparer.Ordinal).First();
                var state = needs.State(id);
                return new PartDto(id.PartNum, info.Name, info.Category, id.ColorId, info.ImageUrl, state.Missing, state.Spares, state.Minifigs, state.Tray);
            }).OrderBy(p => p.Name, StringComparer.Ordinal).ThenBy(p => p.PartNum, StringComparer.Ordinal).ThenBy(p => p.ColorId).ToList();

            var colorIds = pieces.Select(p => p.ColorId).Distinct().ToList();
            var colors = await db.Colors.Where(c => colorIds.Contains(c.Id)).OrderBy(c => c.Id).ToListAsync(cancel);
            var similar = SimilarColors.Find(colors.ConvertAll(c => new ColorSample(c.Id, c.Rgb, c.IsTrans)));
            return new PartList(revision, pieces, colors.ConvertAll(c => new PartColorDto(c.Id, c.Name, c.Rgb, c.IsTrans, similar[c.Id])));
        });

        api.MapGet("/suggestions", async (string partNum, int colorId, int quantity, AppDbContext db, CancellationToken cancel) =>
            quantity is < 1 or > Placing.MaxQuantity
                ? Errors.Invalid("invalid_data")
                : Results.Ok((await db.NeedsAsync([partNum], cancel)).Suggest(new(partNum, colorId), quantity, await db.SummariesAsync(null, 0, cancel))));

        api.MapPost("/placements", async (PlacementRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty || request.PartNum is not { } partNum || !Placing.AreValid(request.Allocations)) return Errors.Invalid("invalid_data");
            var piece = new PieceId(partNum, request.ColorId);

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            if (!await db.Parts.AnyAsync(p => p.PartNum == partNum, cancel) || !await db.Colors.AnyAsync(c => c.Id == request.ColorId, cancel))
                return Errors.NotFound("piece_not_found");

            var needs = await db.NeedsAsync([partNum], cancel);
            if (needs.FirstWithoutRoom(piece, request.Allocations!) is { } taken)
                return await db.PlaceTakenAsync(needs, piece, request.Allocations!, taken, request.PersonId, cancel);
            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Place, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow,
                Movements = Placing.ToMovements(piece, request.Allocations!).ToList(),
            }, cancel);
        });

        // What everybody did last by sorting, searching or with the tray, without what has been undone.
        api.MapGet("/actions", async (string[] type, AppDbContext db, CancellationToken cancel) =>
        {
            var types = type.Select(t => Enum.TryParse<OperationType>(t, true, out var known) ? known : (OperationType?)null).ToList();
            if (types.Count == 0 || types.Contains(null) || types.Contains(OperationType.Undo)) return Errors.Invalid("invalid_data");
            var operations = await db.Operations.AsNoTracking().Include(o => o.Movements)
                .Where(o => types.Contains(o.Type) && !db.Operations.Any(u => u.UndoesOperationId == o.Id))
                .OrderByDescending(o => o.CreatedAt).Take(LastActions).ToListAsync(cancel);
            return Results.Ok(await db.LogAsync(operations, cancel));
        });
    }
}
