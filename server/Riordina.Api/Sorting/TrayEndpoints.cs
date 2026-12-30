using Microsoft.EntityFrameworkCore;
using Riordina.Api.Counting;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Sorting;

/// <summary>Either <paramref name="Delta"/> or <paramref name="All"/>, which adds whatever is to be found when the server saves.</summary>
public sealed record TrayItemRequest(Guid RequestId, int PersonId, string? PartNum, int ColorId, int? Delta, bool? All);

public sealed record TrayPlacement(string? PartNum, int ColorId, IReadOnlyList<AllocationDto>? Allocations);

/// <summary>One piece to all its containers, or all the pieces of a container.</summary>
public sealed record TrayPlacementRequest(Guid RequestId, int PersonId, IReadOnlyList<TrayPlacement>? Items);

/// <param name="Quantity">How many are really in the tray.</param>
public sealed record TrayCorrectionRequest(Guid RequestId, int PersonId, string? PartNum, int ColorId, int Quantity);

/// <param name="LastArrival">Grows every time someone finds more of them. The devices use it for the "Nuovo" label.</param>
/// <param name="FoundBy">Who found the last ones.</param>
public sealed record TrayItem(string PartNum, string Name, int ColorId, string ColorName, string? ImageUrl, int Quantity, long LastArrival, int? FoundBy, Suggestion Where);

public static class TrayEndpoints
{
    public static void MapTray(this RouteGroupBuilder api)
    {
        api.MapGet("/tray", ReadAsync);

        api.MapPost("/tray/items", async (TrayItemRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty || request.PartNum is not { } partNum
                || (request.All == true ? request.Delta is not null : request.Delta is null or 0 or < -Placing.MaxQuantity or > Placing.MaxQuantity))
                return Errors.Invalid("invalid_data");
            var piece = new PieceId(partNum, request.ColorId);

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");

            var needs = await db.NeedsAsync([partNum], cancel);
            var state = needs.State(piece);
            if (!needs.Pieces.Contains(piece) && state.Tray == 0) return Errors.NotFound("piece_not_found");
            var delta = request.All == true ? Domain.Counting.Missing(state.Missing, state.Tray) : request.Delta!.Value;
            switch (Domain.Counting.Check(state.Missing, state.Tray, delta))
            {
                case CountRefusal.Full: return Errors.Conflict("slot_taken");
                case CountRefusal.Empty: return Errors.Conflict("already_moved");
            }
            if (delta == 0) return Results.Ok(new Change(live.Current) { Parts = [state] });

            await db.KeepClaimAsync(request.PersonId, null, partNum, request.ColorId, cancel);
            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Find, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow,
                Movements = [InTray(piece, delta)],
            }, cancel);
        });

        api.MapPost("/tray/placements", async (TrayPlacementRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty || request.Items is not { Count: > 0 and <= Placing.MaxQuantity } items
                || items.Any(i => i?.PartNum is null || !Placing.AreValid(i.Allocations))
                || items.DistinctBy(i => (i.PartNum, i.ColorId)).Count() != items.Count)
                return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");

            var needs = await db.NeedsAsync(items.Select(i => i.PartNum!).Distinct().ToList(), cancel);
            var movements = new List<Movement>();
            foreach (var item in items)
            {
                var piece = new PieceId(item.PartNum!, item.ColorId);
                var quantity = item.Allocations!.Sum(a => a.Quantity);
                if (needs.State(piece).Tray < quantity) return Errors.Conflict("already_moved");
                if (needs.FirstWithoutRoom(piece, item.Allocations!) is { } taken)
                    return await db.PlaceTakenAsync(needs, piece, item.Allocations!, taken, request.PersonId, cancel);
                movements.Add(InTray(piece, -quantity));
                movements.AddRange(Placing.ToMovements(piece, item.Allocations!));
            }
            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Store, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow, Movements = movements,
            }, cancel);
        });

        api.MapPost("/tray/corrections", async (TrayCorrectionRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty || request.PartNum is not { } partNum || request.Quantity is < 0 or > Placing.MaxQuantity)
                return Errors.Invalid("invalid_data");
            var piece = new PieceId(partNum, request.ColorId);

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            var state = (await db.NeedsAsync([partNum], cancel)).State(piece);
            // Only what is already in the tray can be corrected.
            if (state.Tray == 0) return Errors.Conflict("already_moved");
            if (state.Tray == request.Quantity) return Results.Ok(new Change(live.Current) { Parts = [state] });
            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Correct, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow,
                Movements = [InTray(piece, request.Quantity - state.Tray)],
            }, cancel);
        });
    }

    private static Movement InTray(PieceId piece, int quantity) =>
        new() { Place = Place.Tray, PartNum = piece.PartNum, ColorId = piece.ColorId, Kind = PieceKind.Normal, Quantity = quantity };

    /// <summary>In order of arrival. The containers are worked out every time: they depend on the sets of this moment.</summary>
    private static async Task<List<TrayItem>> ReadAsync(AppDbContext db, CancellationToken cancel)
    {
        var partNums = await db.Movements.Where(m => m.Place == Place.Tray)
            .GroupBy(m => new { m.PartNum, m.ColorId }).Where(g => g.Sum(m => m.Quantity) > 0)
            .Select(g => g.Key.PartNum).Distinct().ToListAsync(cancel);
        if (partNums.Count == 0) return [];

        var history = (await db.Movements.Where(m => m.Place == Place.Tray && partNums.Contains(m.PartNum))
            .Join(db.Operations, m => m.OperationId, o => o.Id, (m, o) => new { m.Id, m.PartNum, m.ColorId, m.Quantity, o.Type, o.PersonId })
            .OrderBy(m => m.Id).ToListAsync(cancel)).ToLookup(m => new PieceId(m.PartNum, m.ColorId));
        var needs = await db.NeedsAsync(partNums, cancel);
        var sets = await db.SummariesAsync(null, 0, cancel);
        var names = await db.Parts.Where(p => partNums.Contains(p.PartNum)).ToDictionaryAsync(p => p.PartNum, p => p.Name, cancel);
        var colorIds = needs.Tray.Keys.Select(p => p.ColorId).Distinct().ToList();
        var colors = await db.Colors.Where(c => colorIds.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.Name, cancel);
        var images = (await db.SetParts.Where(p => partNums.Contains(p.PartNum) && colorIds.Contains(p.ColorId) && p.ImageUrl != null)
            .GroupBy(p => new { p.PartNum, p.ColorId }).Select(g => new { g.Key, Url = g.Min(p => p.ImageUrl) })
            .ToListAsync(cancel)).ToDictionary(g => new PieceId(g.Key.PartNum, g.Key.ColorId), g => g.Url);

        var items = new List<(long Arrival, TrayItem Item)>();
        foreach (var (piece, quantity) in needs.Tray)
        {
            // A piece that was put away and found again arrives again, at the bottom.
            var (total, arrival) = (0, 0L);
            foreach (var m in history[piece])
            {
                if (total == 0) arrival = m.Id;
                total += m.Quantity;
            }
            var last = history[piece].LastOrDefault(m => m.Type == OperationType.Find && m.Quantity > 0);
            items.Add((arrival, new(piece.PartNum, names[piece.PartNum], piece.ColorId, colors[piece.ColorId], images.GetValueOrDefault(piece), quantity,
                last?.Id ?? 0, last?.PersonId, needs.Suggest(piece, quantity, sets))));
        }
        return items.OrderBy(i => i.Arrival).Select(i => i.Item).ToList();
    }
}
