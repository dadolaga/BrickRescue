using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Domain;

namespace Riordina.Api.Sets;

/// <param name="Expected">Normal pieces the set needs.</param>
/// <param name="Found">Normal pieces in the container, never more than needed.</param>
/// <param name="BinPieces">All the pieces in the container, spares included.</param>
/// <param name="Revision">The higher one is the more recent, see <see cref="Live.LiveUpdates"/>.</param>
public sealed record SetSummary(int Id, string SetNum, string Name, int Year, string? ImageUrl, SetStatus Status, int? BinNumber,
    int Expected, int Found, int BinPieces, bool HasInstructions, bool HasStickers, bool HasBox, long Revision);

/// <param name="Expected">How many of this piece the set needs.</param>
public sealed record BinContent(int OwnedSetId, string PartNum, int ColorId, PieceKind Kind, int Quantity, int Expected);

public static class SetQueries
{
    public static Task<List<int>> UsedBinsAsync(this AppDbContext db, CancellationToken cancel) =>
        db.OwnedSets.Where(s => s.RemovedAt == null && s.BinNumber != null).Select(s => s.BinNumber!.Value).ToListAsync(cancel);

    public static Task<OwnedSet?> FindSetAsync(this AppDbContext db, int id, CancellationToken cancel) =>
        db.OwnedSets.SingleOrDefaultAsync(s => s.Id == id && s.RemovedAt == null, cancel);

    /// <summary>What is in the container of a set, or of every set: the sum of the movements.</summary>
    public static Task<List<BinContent>> BinContentsAsync(this AppDbContext db, int? setId, CancellationToken cancel) =>
        db.Movements
            .Where(m => m.Place == Place.Bin && m.OwnedSet!.RemovedAt == null && (setId == null || m.OwnedSetId == setId))
            .GroupBy(m => new { Id = m.OwnedSetId!.Value, m.OwnedSet!.SetNum, m.PartNum, m.ColorId, m.Kind })
            .Select(g => new { g.Key, Quantity = g.Sum(m => m.Quantity) })
            .Where(g => g.Quantity != 0)
            .Select(g => new BinContent(g.Key.Id, g.Key.PartNum, g.Key.ColorId, g.Key.Kind, g.Quantity,
                db.SetParts.Where(p => p.SetNum == g.Key.SetNum && p.PartNum == g.Key.PartNum && p.ColorId == g.Key.ColorId && p.Kind == g.Key.Kind)
                    .Sum(p => p.Quantity)))
            .ToListAsync(cancel);

    public static async Task<SetSummary?> SummaryAsync(this AppDbContext db, int id, long revision, CancellationToken cancel) =>
        (await db.SummariesAsync(id, revision, cancel)).SingleOrDefault();

    /// <summary>One set or all of them: first those to be sorted, by order number, then the built ones.</summary>
    public static async Task<List<SetSummary>> SummariesAsync(this AppDbContext db, int? id, long revision, CancellationToken cancel)
    {
        var sets = await db.OwnedSets
            .Where(s => s.RemovedAt == null && (id == null || s.Id == id))
            .OrderBy(s => s.BinNumber == null).ThenBy(s => s.BinNumber).ThenBy(s => s.Id)
            .Select(s => new SetSummary(s.Id, s.SetNum, s.Set!.Name, s.Set.Year, s.Set.ImageUrl, s.Status, s.BinNumber,
                db.SetParts.Where(p => p.SetNum == s.SetNum && p.Kind == PieceKind.Normal).Sum(p => p.Quantity),
                0, 0, s.HasInstructions, s.HasStickers, s.HasBox, revision))
            .ToListAsync(cancel);
        var contents = (await db.BinContentsAsync(id, cancel)).ToLookup(c => c.OwnedSetId);
        return sets.ConvertAll(s => s with
        {
            Found = contents[s.Id].Where(c => c.Kind == PieceKind.Normal).Sum(c => Math.Min(c.Quantity, c.Expected)),
            BinPieces = contents[s.Id].Sum(c => c.Quantity),
        });
    }
}
