using System.Text;
using Microsoft.EntityFrameworkCore;
using Riordina.Api.Counting;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.Sets;
using Riordina.Api.Sorting;
using Riordina.Domain;

namespace Riordina.Api.Missing;

/// <param name="FromSetId">Empty for "In più".</param>
public sealed record TransferRequest(Guid RequestId, int PersonId, string? PartNum, int ColorId, int? FromSetId, int ToSetId, int Quantity);

public sealed record DismantleRequest(Guid RequestId, int PersonId);

public static class MissingEndpoints
{
    public static void MapMissing(this RouteGroupBuilder api)
    {
        api.MapGet("/missing", (int? setId, AppDbContext db, CancellationToken cancel) => db.MissingAsync(setId, cancel));

        api.MapGet("/missing/export", async (int? setId, int? file, AppDbContext db, CancellationToken cancel) =>
        {
            var files = BrickLinkList.Files((await db.MissingAsync(setId, cancel)).Pieces.ToBrickLink());
            var number = file ?? 1;
            if (number < 1 || number > files.Count) return Errors.NotFound("not_found");
            var setNum = setId is { } id ? (await db.FindSetAsync(id, cancel))?.SetNum : null;
            var name = $"bricklink-{setNum ?? "tutti"}{(files.Count > 1 ? $"-parte-{number}" : "")}.xml";
            return Results.File(Encoding.UTF8.GetBytes(files[number - 1]), "application/xml", name);
        });

        api.MapPost("/transfers", async (TransferRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty || request.PartNum is not { } partNum || request.Quantity is < 1 or > Placing.MaxQuantity
                || request.FromSetId == request.ToSetId)
                return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.ReadChangeAsync(request.RequestId, live.Current, cancel) is { } saved) return Results.Ok(saved);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");

            if (await db.FindSetAsync(request.ToSetId, cancel) is not { } to) return Errors.NotFound("set_not_found");
            if (to.Status == SetStatus.Built) return Errors.Conflict("set_built");
            var needs = await db.NeedsAsync([partNum], cancel);
            var piece = new PieceId(partNum, request.ColorId);
            if (needs.Room(piece, to.Id, PieceKind.Normal) < request.Quantity) return Errors.Conflict("slot_taken");

            var movements = new List<Movement>();
            if (request.FromSetId is { } fromId)
            {
                if (await db.FindSetAsync(fromId, cancel) is not { } from) return Errors.NotFound("set_not_found");
                if (from.Status == SetStatus.Built) return Errors.Conflict("set_built");
                var taken = Transfers.Take(request.Quantity,
                    await db.FoundAsync(fromId, partNum, request.ColorId, PieceKind.Spare, cancel),
                    await db.FoundAsync(fromId, partNum, request.ColorId, PieceKind.Normal, cancel),
                    await db.FoundAsync(fromId, partNum, request.ColorId, PieceKind.Minifig, cancel));
                if (taken.Count == 0) return Errors.Conflict("already_moved");
                movements.AddRange(taken.Select(t => Moved(Place.Bin, fromId, piece, t.Kind, -t.Quantity)));
            }
            else
            {
                if (await db.InPlaceAsync(Place.Extra, partNum, request.ColorId, cancel) < request.Quantity) return Errors.Conflict("already_moved");
                movements.Add(Moved(Place.Extra, null, piece, PieceKind.Normal, -request.Quantity));
            }
            movements.Add(Moved(Place.Bin, to.Id, piece, PieceKind.Normal, request.Quantity));
            return await db.SaveChangeAsync(live, transaction, new()
            {
                Id = request.RequestId, Type = OperationType.Transfer, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow, Movements = movements,
            }, cancel);
        });

        // Takes a built set apart to use its pieces: it becomes a set to be sorted with everything in its container.
        api.MapPost("/sets/{id:int}/dismantle", async (int id, DismantleRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (request.RequestId == Guid.Empty) return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            if (await db.FindSetAsync(id, cancel) is not { } set) return Errors.NotFound("set_not_found");
            // Already done, by this request or by someone else.
            if (set.Status == SetStatus.ToSort) return Results.Ok(new Change(live.Current) { Sets = [(await db.SummaryAsync(id, live.Current, cancel))!] });

            var found = (await db.BinContentsAsync(id, cancel)).ToDictionary(c => (c.PartNum, c.ColorId, c.Kind), c => c.Quantity);
            var expected = await db.SetParts.Where(p => p.SetNum == set.SetNum && (p.Kind == PieceKind.Normal || p.Kind == PieceKind.Minifig)).ToListAsync(cancel);
            var operation = new Operation
            {
                Id = request.RequestId, Type = OperationType.Dismantle, PersonId = request.PersonId, CreatedAt = DateTime.UtcNow,
                Movements = [.. expected
                    .Select(p => Moved(Place.Bin, id, new(p.PartNum, p.ColorId), p.Kind, Domain.Counting.Missing(p.Quantity, found.GetValueOrDefault((p.PartNum, p.ColorId, p.Kind)))))
                    .Where(m => m.Quantity > 0)],
            };
            set.Status = SetStatus.ToSort;
            set.BinNumber = BinNumbers.LowestFree(await db.UsedBinsAsync(cancel));
            db.Operations.Add(operation);
            await db.SaveChangesAsync(cancel);
            var change = new Change(live.Next());
            change = change with { Sets = [(await db.SummaryAsync(id, change.Revision, cancel))!] };
            await transaction.CommitAsync(cancel);
            live.Saved(change);
            return Results.Json(change, statusCode: StatusCodes.Status201Created);
        });
    }

    private static Movement Moved(Place place, int? setId, PieceId piece, PieceKind kind, int quantity) =>
        new() { Place = place, OwnedSetId = setId, PartNum = piece.PartNum, ColorId = piece.ColorId, Kind = kind, Quantity = quantity };
}
