using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.Sets;
using Riordina.Api.Sorting;
using Riordina.Domain;

namespace Riordina.Api.Counting;

/// <param name="Quantity">How many pieces this operation moved.</param>
/// <param name="Found">How many are now in the container of the set.</param>
public sealed record PieceCount(int SetId, string PartNum, int ColorId, PieceKind Kind, int Quantity, int Found);

/// <summary>Pieces entering the tray, or leaving it when negative.</summary>
public sealed record TrayMove(string PartNum, int ColorId, int Quantity);

/// <summary>Something a person did to the pieces of a set, not undone. The same operation can have several.</summary>
public sealed record SetAction(Guid Id, int SetId, int? PersonId, string PartNum, int ColorId, PieceKind Kind, int Quantity, DateTime CreatedAt);

/// <summary>Something a person did while sorting, or with the tray. Counting a set has its own list.</summary>
public sealed record LogEntry(Guid Id, OperationType Type, int? PersonId, DateTime CreatedAt, IReadOnlyList<LogMove> Moves);

/// <param name="SetId">Only for a container.</param>
public sealed record LogMove(string PartNum, string Name, int ColorId, string ColorName, Place Place, int? SetId, int Quantity);

/// <summary>Every operation on the pieces is saved and read here.</summary>
public static class SavedChanges
{
    /// <summary>Saves what is waiting, answers and tells the other devices. Call it while holding the lock on changes.</summary>
    public static async Task<IResult> SaveChangeAsync(this AppDbContext db, LiveUpdates live, IDbContextTransaction transaction, Operation operation, CancellationToken cancel)
    {
        db.Operations.Add(operation);
        await db.SaveChangesAsync(cancel);
        var change = (await db.ReadChangeAsync(operation.Id, live.Next(), cancel))!;
        await transaction.CommitAsync(cancel);
        live.Saved(change);
        return Results.Json(change, statusCode: StatusCodes.Status201Created);
    }

    /// <summary>An operation that is already saved, with the numbers of this moment.</summary>
    public static async Task<Change?> ReadChangeAsync(this AppDbContext db, Guid id, long revision, CancellationToken cancel)
    {
        var operation = await db.Operations.AsNoTracking().Include(o => o.Movements).SingleOrDefaultAsync(o => o.Id == id, cancel);
        if (operation is null) return null;
        var bins = operation.Movements.Where(m => m.Place == Place.Bin).OrderBy(m => m.Id).ToList();
        var pieces = new List<PieceCount>();
        foreach (var m in bins)
            pieces.Add(new(m.OwnedSetId!.Value, m.PartNum, m.ColorId, m.Kind, m.Quantity,
                await db.FoundAsync(m.OwnedSetId.Value, m.PartNum, m.ColorId, m.Kind, cancel)));
        var sets = new List<SetSummary>();
        foreach (var setId in bins.Select(m => m.OwnedSetId!.Value).Distinct())
            if (await db.SummaryAsync(setId, revision, cancel) is { } set) sets.Add(set);
        var undo = operation.Type == OperationType.Undo;
        return new(revision, id, operation.Type, operation.PersonId, operation.UndoesOperationId)
        {
            Pieces = pieces,
            Sets = sets,
            Tray = operation.Movements.Where(m => m.Place == Place.Tray).Select(m => new TrayMove(m.PartNum, m.ColorId, m.Quantity)).ToList(),
            Parts = await db.StatesAsync(operation.Movements.Select(m => new PieceId(m.PartNum, m.ColorId)), cancel),
            Actions = undo ? [] : bins.ConvertAll(m => new SetAction(id, m.OwnedSetId!.Value, operation.PersonId, m.PartNum, m.ColorId, m.Kind, m.Quantity, operation.CreatedAt)),
            Log = undo || operation.Type == OperationType.Count ? null : (await db.LogAsync([operation], cancel))[0],
        };
    }

    public static async Task<IReadOnlyList<PieceState>> StatesAsync(this AppDbContext db, IEnumerable<PieceId> pieces, CancellationToken cancel)
    {
        var ids = pieces.Distinct().ToList();
        var needs = await db.NeedsAsync(ids.Select(p => p.PartNum).Distinct().ToList(), cancel);
        return ids.ConvertAll(needs.State);
    }

    /// <summary>With the names, because the piece may no longer be in any set.</summary>
    public static async Task<List<LogEntry>> LogAsync(this AppDbContext db, IReadOnlyList<Operation> operations, CancellationToken cancel)
    {
        var movements = operations.SelectMany(o => o.Movements).ToList();
        var partNums = movements.Select(m => m.PartNum).Distinct().ToList();
        var colorIds = movements.Select(m => m.ColorId).Distinct().ToList();
        var parts = await db.Parts.Where(p => partNums.Contains(p.PartNum)).ToDictionaryAsync(p => p.PartNum, p => p.Name, cancel);
        var colors = await db.Colors.Where(c => colorIds.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.Name, cancel);
        return operations.Select(o => new LogEntry(o.Id, o.Type, o.PersonId, o.CreatedAt, o.Movements.OrderBy(m => m.Id)
            .Select(m => new LogMove(m.PartNum, parts[m.PartNum], m.ColorId, colors[m.ColorId], m.Place, m.OwnedSetId, m.Quantity)).ToList())).ToList();
    }

    public static Task<int> FoundAsync(this AppDbContext db, int setId, string partNum, int colorId, PieceKind kind, CancellationToken cancel) =>
        db.Movements.Where(m => m.OwnedSetId == setId && m.PartNum == partNum && m.ColorId == colorId && m.Kind == kind).SumAsync(m => m.Quantity, cancel);

    /// <summary>Pieces in the tray, or in "In più".</summary>
    public static Task<int> InPlaceAsync(this AppDbContext db, Place place, string partNum, int colorId, CancellationToken cancel) =>
        db.Movements.Where(m => m.Place == place && m.PartNum == partNum && m.ColorId == colorId).SumAsync(m => m.Quantity, cancel);

    /// <summary>Whoever is counting a piece is still looking for it: "Lo cerco io" lasts longer.</summary>
    public static Task KeepClaimAsync(this AppDbContext db, int personId, int? setId, string partNum, int colorId, CancellationToken cancel) =>
        db.SearchClaims
            .Where(c => c.PersonId == personId && c.OwnedSetId == setId && c.PartNum == partNum && c.ColorId == colorId)
            .ExecuteUpdateAsync(c => c.SetProperty(x => x.ExpiresAt, DateTime.UtcNow + People.PeopleEndpoints.ClaimLife), cancel);
}
