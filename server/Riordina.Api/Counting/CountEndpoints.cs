using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Counting;

/// <summary>Either <paramref name="Delta"/> or <paramref name="All"/>, which adds whatever is missing when the server saves.</summary>
public sealed record CountRequest(Guid RequestId, int PersonId, string? PartNum, int ColorId, PieceKind? Kind, int? Delta, bool? All);

public sealed record UndoRequest(Guid RequestId, int PersonId);

public static class CountEndpoints
{
    private const int MaxDelta = 10_000;
    private const int LastActions = 30;

    public static void MapCounting(this RouteGroupBuilder api)
    {
        api.MapPost("/sets/{id:int}/counts", async (int id, CountRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            // Minifigures and stickers are not counted.
            if (request.RequestId == Guid.Empty || request.PartNum is not { } partNum || request.Kind is not (PieceKind.Normal or PieceKind.Spare)
                || (request.All == true ? request.Delta is not null : request.Delta is null or 0 or < -MaxDelta or > MaxDelta))
                return Errors.Invalid("invalid_data");
            var kind = request.Kind.Value;

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            if (await db.FindSetAsync(id, cancel) is not { } set) return Errors.NotFound("set_not_found");
            if (set.Status == SetStatus.Built) return Errors.Conflict("set_built");

            var expected = await db.SetParts
                .Where(p => p.SetNum == set.SetNum && p.PartNum == partNum && p.ColorId == request.ColorId && p.Kind == kind)
                .Select(p => p.Quantity).SingleOrDefaultAsync(cancel);
            var found = await db.FoundAsync(id, partNum, request.ColorId, kind, cancel);
            if (expected == 0 && found == 0) return Errors.NotFound("piece_not_found");

            var delta = request.All == true ? Domain.Counting.Missing(expected, found) : request.Delta!.Value;
            switch (Domain.Counting.Check(expected, found, delta))
            {
                case CountRefusal.Full: return Errors.Conflict("slot_taken");
                case CountRefusal.Empty: return Errors.Conflict("already_moved");
            }
            if (delta == 0)
                return Results.Ok(new Change(live.Current)
                {
                    Pieces = [new(id, partNum, request.ColorId, kind, 0, found)],
                    Sets = [(await db.SummaryAsync(id, live.Current, cancel))!],
                });

            await db.KeepClaimAsync(request.PersonId, id, partNum, request.ColorId, cancel);
            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Count, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow,
                Movements = [new() { Place = Place.Bin, OwnedSetId = id, PartNum = partNum, ColorId = request.ColorId, Kind = kind, Quantity = delta }],
            }, cancel);
        });

        // What everybody did last to this set, also by sorting, without what has been undone.
        api.MapGet("/sets/{id:int}/actions", async (int id, AppDbContext db, CancellationToken cancel) =>
            await db.Movements
                .Where(m => m.OwnedSetId == id)
                .Join(db.Operations, m => m.OperationId, o => o.Id, (m, o) => new { m, o })
                // Taking a set apart moves all its pieces: it is not something to undo one tap later.
                .Where(x => x.o.Type != OperationType.Undo && x.o.Type != OperationType.Dismantle && !db.Operations.Any(u => u.UndoesOperationId == x.o.Id))
                .OrderByDescending(x => x.m.Id).Take(LastActions)
                .Select(x => new SetAction(x.o.Id, id, x.o.PersonId, x.m.PartNum, x.m.ColorId, x.m.Kind, x.m.Quantity, x.o.CreatedAt))
                .ToListAsync(cancel));

        api.MapPost("/operations/{id:guid}/undo", async (Guid id, UndoRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty) return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            var operation = await db.Operations.Include(o => o.Movements).SingleOrDefaultAsync(o => o.Id == id, cancel);
            if (operation is null) return Errors.NotFound("operation_not_found");
            if (operation.Type == OperationType.Undo || await db.Operations.AnyAsync(o => o.UndoesOperationId == id, cancel))
                return Errors.Conflict("already_undone");
            if (operation.PersonId is { } author && author != request.PersonId) return Errors.Conflict("not_yours");

            // The opposite movements must still make sense: in the meantime others may have changed the same pieces.
            foreach (var m in operation.Movements)
            {
                if (m.Place != Place.Bin)
                {
                    if (await db.InPlaceAsync(m.Place, m.PartNum, m.ColorId, cancel) < m.Quantity) return Errors.Conflict("already_moved");
                    continue;
                }
                if (await db.FindSetAsync(m.OwnedSetId!.Value, cancel) is not { } set) return Errors.NotFound("set_not_found");
                if (set.Status == SetStatus.Built) return Errors.Conflict("set_built");
                var expected = await db.SetParts
                    .Where(p => p.SetNum == set.SetNum && p.PartNum == m.PartNum && p.ColorId == m.ColorId && p.Kind == m.Kind)
                    .Select(p => p.Quantity).SingleOrDefaultAsync(cancel);
                var found = await db.FoundAsync(set.Id, m.PartNum, m.ColorId, m.Kind, cancel);
                if (Domain.Counting.Check(expected, found, -m.Quantity) != CountRefusal.None) return Errors.Conflict("already_moved");
            }

            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Undo, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow, UndoesOperationId = id,
                Movements = operation.Movements.ConvertAll(m => new Movement
                {
                    Place = m.Place, OwnedSetId = m.OwnedSetId, PartNum = m.PartNum, ColorId = m.ColorId, Kind = m.Kind, Quantity = -m.Quantity,
                }),
            }, cancel);
        });
    }
}
