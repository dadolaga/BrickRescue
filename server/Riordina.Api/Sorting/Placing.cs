using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Sorting;

/// <param name="Place"><c>bin</c> or <c>extra</c>.</param>
/// <param name="SetId">Only for a container.</param>
public sealed record AllocationDto(Place Place, int? SetId, PieceKind Kind, int Quantity);

/// <summary>Where some pieces go now.</summary>
/// <param name="ToChoose">Pieces that may belong to a minifigure: the person picks one of the choices, or "In più".</param>
public sealed record Suggestion(int Quantity, IReadOnlyList<AllocationDto> Allocations, int ToChoose, IReadOnlyList<MinifigChoice> Choices);

/// <summary>Checks and saves what people say they have put in the containers.</summary>
public static class Placing
{
    public const int MaxQuantity = 10_000;

    public static Suggestion Suggest(this Needs needs, PieceId piece, int quantity, IEnumerable<SetSummary> sets)
    {
        var result = needs.Assign(piece, quantity, sets);
        return new(quantity,
            result.Allocations.Select(a => new AllocationDto(a.SetId is null ? Place.Extra : Place.Bin, a.SetId, a.Kind, a.Quantity)).ToList(),
            result.ToChoose, result.Choices);
    }

    public static bool AreValid(IReadOnlyList<AllocationDto>? allocations) =>
        allocations is { Count: > 0 } && allocations.All(a => a is { Quantity: > 0 and <= MaxQuantity } && a.Kind != PieceKind.Sticker
            && (a.Place == Place.Bin ? a.SetId is not null : a.Place == Place.Extra && a.SetId is null))
        && allocations.Sum(a => (long)a.Quantity) <= MaxQuantity;

    /// <summary>The order of the percentages may have changed: what matters is that there is still place.</summary>
    /// <returns>The first allocation that no longer fits.</returns>
    public static AllocationDto? FirstWithoutRoom(this Needs needs, PieceId piece, IReadOnlyList<AllocationDto> allocations) =>
        allocations.Where(a => a.Place == Place.Bin).GroupBy(a => (a.SetId, a.Kind))
            .Where(g => g.Sum(a => a.Quantity) > needs.Room(piece, g.Key.SetId!.Value, g.Key.Kind))
            .Select(g => g.First()).FirstOrDefault();

    public static IEnumerable<Movement> ToMovements(PieceId piece, IEnumerable<AllocationDto> allocations) =>
        allocations.GroupBy(a => (a.Place, a.SetId, Kind: a.Place == Place.Extra ? PieceKind.Normal : a.Kind))
            .Select(g => new Movement
            {
                Place = g.Key.Place, OwnedSetId = g.Key.SetId, Kind = g.Key.Kind,
                PartNum = piece.PartNum, ColorId = piece.ColorId, Quantity = g.Sum(a => a.Quantity),
            });

    /// <summary>Nothing is saved: the answer says who took the place and where the pieces go now.</summary>
    public static async Task<IResult> PlaceTakenAsync(this AppDbContext db, Needs needs, PieceId piece, IReadOnlyList<AllocationDto> allocations,
        AllocationDto taken, int personId, CancellationToken cancel)
    {
        var last = await db.Movements
            .Where(m => m.OwnedSetId == taken.SetId && m.PartNum == piece.PartNum && m.ColorId == piece.ColorId && m.Kind == taken.Kind && m.Quantity > 0)
            .OrderByDescending(m => m.Id)
            .Join(db.Operations, m => m.OperationId, o => o.Id, (_, o) => o.PersonId).FirstOrDefaultAsync(cancel);
        return Results.Json(new
        {
            code = "slot_taken",
            takenBy = last == personId ? null : last,
            takenSetId = taken.SetId,
            newAllocations = needs.Suggest(piece, allocations.Sum(a => a.Quantity), await db.SummariesAsync(null, 0, cancel)),
        }, statusCode: StatusCodes.Status409Conflict);
    }
}
