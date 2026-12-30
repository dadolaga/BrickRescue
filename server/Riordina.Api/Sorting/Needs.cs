using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Api.Sets;
using Riordina.Domain;

namespace Riordina.Api.Sorting;

/// <summary>A piece is an exact part and a color.</summary>
public readonly record struct PieceId(string PartNum, int ColorId);

/// <summary>A piece across all the sets to be sorted.</summary>
/// <param name="Missing">Normal pieces the sets still need, those in the tray included.</param>
/// <param name="Spares">Spares not found yet.</param>
/// <param name="Minifigs">Pieces of minifigures not put in the containers yet.</param>
/// <param name="Tray">How many are in the tray.</param>
public sealed record PieceState(string PartNum, int ColorId, int Missing, int Spares, int Minifigs, int Tray);

/// <summary>What a set needs of a piece, for one kind.</summary>
public sealed record PieceNeed(int SetId, string PartNum, int ColorId, PieceKind Kind, int Expected, int Found)
{
    public int Missing => Domain.Counting.Missing(Expected, Found);
}

/// <summary>What the sets to be sorted need, and what is in the tray.</summary>
public sealed class Needs(IEnumerable<PieceNeed> needs, Dictionary<PieceId, int> tray)
{
    private readonly ILookup<PieceId, PieceNeed> _needs = needs.ToLookup(n => new PieceId(n.PartNum, n.ColorId));

    public IEnumerable<PieceId> Pieces => _needs.Select(n => n.Key);
    public IReadOnlyDictionary<PieceId, int> Tray => tray;

    public PieceState State(PieceId piece) => new(piece.PartNum, piece.ColorId,
        Missing(piece, PieceKind.Normal), Missing(piece, PieceKind.Spare), Missing(piece, PieceKind.Minifig), tray.GetValueOrDefault(piece));

    /// <summary>What a set still needs. Zero when it is built, removed or does not use the piece.</summary>
    public int Room(PieceId piece, int setId, PieceKind kind) =>
        _needs[piece].Where(n => n.SetId == setId && n.Kind == kind).Sum(n => n.Missing);

    /// <summary>The assignment rule on the numbers of this moment.</summary>
    public Assignment Assign(PieceId piece, int quantity, IEnumerable<SetSummary> sets) =>
        AssignmentRule.Assign(quantity, sets.Where(s => s.Status == SetStatus.ToSort).Select(s => new SetNeed(s.Id, s.BinNumber!.Value, s.Expected, s.Found,
            Room(piece, s.Id, PieceKind.Normal), Room(piece, s.Id, PieceKind.Spare), Room(piece, s.Id, PieceKind.Minifig))));

    private int Missing(PieceId piece, PieceKind kind) => _needs[piece].Where(n => n.Kind == kind).Sum(n => n.Missing);
}

public static class NeedsQueries
{
    /// <param name="parts">Only these parts, in all colors. Empty for all.</param>
    public static async Task<Needs> NeedsAsync(this AppDbContext db, IReadOnlyCollection<string>? parts, CancellationToken cancel)
    {
        var wanted = db.SetParts.Where(p => p.Kind != PieceKind.Sticker);
        var moved = db.Movements.AsQueryable();
        if (parts is not null)
        {
            wanted = wanted.Where(p => parts.Contains(p.PartNum));
            moved = moved.Where(m => parts.Contains(m.PartNum));
        }

        var found = (await moved
            .Where(m => m.Place == Place.Bin && m.OwnedSet!.RemovedAt == null && m.OwnedSet.Status == SetStatus.ToSort)
            .GroupBy(m => new { Id = m.OwnedSetId!.Value, m.PartNum, m.ColorId, m.Kind })
            .Select(g => new { g.Key, Quantity = g.Sum(m => m.Quantity) })
            .ToListAsync(cancel)).ToDictionary(g => g.Key, g => g.Quantity);
        var needs = (await db.OwnedSets.Where(s => s.RemovedAt == null && s.Status == SetStatus.ToSort)
            .Join(wanted, s => s.SetNum, p => p.SetNum, (s, p) => new { s.Id, p.PartNum, p.ColorId, p.Kind, p.Quantity })
            .ToListAsync(cancel))
            .ConvertAll(n => new PieceNeed(n.Id, n.PartNum, n.ColorId, n.Kind, n.Quantity,
                found.GetValueOrDefault(new { n.Id, n.PartNum, n.ColorId, n.Kind })));
        var tray = (await moved.Where(m => m.Place == Place.Tray)
            .GroupBy(m => new { m.PartNum, m.ColorId })
            .Select(g => new { g.Key, Quantity = g.Sum(m => m.Quantity) })
            .Where(g => g.Quantity != 0)
            .ToListAsync(cancel)).ToDictionary(g => new PieceId(g.Key.PartNum, g.Key.ColorId), g => g.Quantity);
        return new(needs, tray);
    }
}
