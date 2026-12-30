using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.People;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Counting;

/// <summary>Either <paramref name="Delta"/> or <paramref name="All"/>, which adds whatever is missing when the server saves.</summary>
public sealed record CountRequest(Guid RequestId, int PersonId, string? PartNum, int ColorId, PieceKind? Kind, int? Delta, bool? All);

public sealed record UndoRequest(Guid RequestId, int PersonId);

/// <param name="Quantity">How many pieces this operation moved.</param>
/// <param name="Found">How many are now in the container of the set.</param>
public sealed record PieceCount(int SetId, string PartNum, int ColorId, PieceKind Kind, int Quantity, int Found);

/// <summary>Something a person did to the pieces of a set, not undone.</summary>
public sealed record SetAction(Guid Id, int SetId, int? PersonId, string PartNum, int ColorId, PieceKind Kind, int Quantity, DateTime CreatedAt);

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
            if (await ReadAsync(db, request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            if (await db.FindSetAsync(id, cancel) is not { } set) return Errors.NotFound("set_not_found");
            if (set.Status == SetStatus.Built) return Errors.Conflict("set_built");

            var expected = await db.SetParts
                .Where(p => p.SetNum == set.SetNum && p.PartNum == partNum && p.ColorId == request.ColorId && p.Kind == kind)
                .Select(p => p.Quantity).SingleOrDefaultAsync(cancel);
            var found = await FoundAsync(db, id, partNum, request.ColorId, kind, cancel);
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

            // Whoever is counting a piece is still looking for it.
            await db.SearchClaims
                .Where(c => c.PersonId == request.PersonId && c.OwnedSetId == id && c.PartNum == partNum && c.ColorId == request.ColorId)
                .ExecuteUpdateAsync(c => c.SetProperty(x => x.ExpiresAt, DateTime.UtcNow + PeopleEndpoints.ClaimLife), cancel);

            db.Operations.Add(new Operation
            {
                Id = request.RequestId, Type = OperationType.Count, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow,
                Movements = [new() { Place = Place.Bin, OwnedSetId = id, PartNum = partNum, ColorId = request.ColorId, Kind = kind, Quantity = delta }],
            });
            return await SaveAsync(db, live, transaction, request.RequestId, cancel);
        });

        // What everybody did last, without what has been undone.
        api.MapGet("/sets/{id:int}/actions", async (int id, AppDbContext db, CancellationToken cancel) =>
            await db.Movements
                .Where(m => m.OwnedSetId == id)
                .Join(db.Operations, m => m.OperationId, o => o.Id, (m, o) => new { m, o })
                .Where(x => x.o.Type == OperationType.Count && !db.Operations.Any(u => u.UndoesOperationId == x.o.Id))
                .OrderByDescending(x => x.m.Id).Take(LastActions)
                .Select(x => new SetAction(x.o.Id, id, x.o.PersonId, x.m.PartNum, x.m.ColorId, x.m.Kind, x.m.Quantity, x.o.CreatedAt))
                .ToListAsync(cancel));

        api.MapPost("/operations/{id:guid}/undo", async (Guid id, UndoRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty) return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await ReadAsync(db, request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            var operation = await db.Operations.Include(o => o.Movements).SingleOrDefaultAsync(o => o.Id == id, cancel);
            if (operation is null) return Errors.NotFound("operation_not_found");
            if (operation.Type == OperationType.Undo || await db.Operations.AnyAsync(o => o.UndoesOperationId == id, cancel))
                return Errors.Conflict("already_undone");
            if (operation.PersonId is { } author && author != request.PersonId) return Errors.Conflict("not_yours");

            // The opposite movements must still make sense: in the meantime others may have changed the same pieces.
            foreach (var m in operation.Movements)
            {
                if (await db.FindSetAsync(m.OwnedSetId!.Value, cancel) is not { } set) return Errors.NotFound("set_not_found");
                if (set.Status == SetStatus.Built) return Errors.Conflict("set_built");
                var expected = await db.SetParts
                    .Where(p => p.SetNum == set.SetNum && p.PartNum == m.PartNum && p.ColorId == m.ColorId && p.Kind == m.Kind)
                    .Select(p => p.Quantity).SingleOrDefaultAsync(cancel);
                var found = await FoundAsync(db, set.Id, m.PartNum, m.ColorId, m.Kind, cancel);
                if (Domain.Counting.Check(expected, found, -m.Quantity) != CountRefusal.None) return Errors.Conflict("already_moved");
            }

            db.Operations.Add(new Operation
            {
                Id = request.RequestId, Type = OperationType.Undo, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow, UndoesOperationId = id,
                Movements = operation.Movements.ConvertAll(m => new Movement
                {
                    Place = m.Place, OwnedSetId = m.OwnedSetId, PartNum = m.PartNum, ColorId = m.ColorId, Kind = m.Kind, Quantity = -m.Quantity,
                }),
            });
            return await SaveAsync(db, live, transaction, request.RequestId, cancel);
        });
    }

    private static async Task<IResult> SaveAsync(AppDbContext db, LiveUpdates live, IDbContextTransaction transaction, Guid requestId, CancellationToken cancel)
    {
        await db.SaveChangesAsync(cancel);
        var change = (await ReadAsync(db, requestId, live.Next(), cancel))!;
        await transaction.CommitAsync(cancel);
        live.Saved(change);
        return Results.Json(change, statusCode: StatusCodes.Status201Created);
    }

    /// <summary>An operation that is already saved, with the numbers of this moment.</summary>
    private static async Task<Change?> ReadAsync(AppDbContext db, Guid id, long revision, CancellationToken cancel)
    {
        var operation = await db.Operations.AsNoTracking().Include(o => o.Movements).SingleOrDefaultAsync(o => o.Id == id, cancel);
        if (operation is null) return null;
        var movements = operation.Movements.Where(m => m.OwnedSetId != null).ToList();
        var pieces = new List<PieceCount>();
        foreach (var m in movements)
            pieces.Add(new(m.OwnedSetId!.Value, m.PartNum, m.ColorId, m.Kind, m.Quantity,
                await FoundAsync(db, m.OwnedSetId.Value, m.PartNum, m.ColorId, m.Kind, cancel)));
        var sets = new List<SetSummary>();
        foreach (var setId in movements.Select(m => m.OwnedSetId!.Value).Distinct())
            if (await db.SummaryAsync(setId, revision, cancel) is { } set) sets.Add(set);
        var action = operation.Type == OperationType.Count && movements is [var only, ..]
            ? new SetAction(id, only.OwnedSetId!.Value, operation.PersonId, only.PartNum, only.ColorId, only.Kind, only.Quantity, operation.CreatedAt)
            : null;
        return new(revision, id, operation.PersonId, action, operation.UndoesOperationId) { Pieces = pieces, Sets = sets };
    }

    private static Task<int> FoundAsync(AppDbContext db, int setId, string partNum, int colorId, PieceKind kind, CancellationToken cancel) =>
        db.Movements.Where(m => m.OwnedSetId == setId && m.PartNum == partNum && m.ColorId == colorId && m.Kind == kind).SumAsync(m => m.Quantity, cancel);
}
