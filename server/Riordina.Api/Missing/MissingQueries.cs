using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Api.Sets;
using Riordina.Api.Sorting;
using Riordina.Domain;

namespace Riordina.Api.Missing;

/// <summary>How many pieces a set still has to get, without those waiting in the tray for it.</summary>
public sealed record MissingSet(int SetId, int Missing);

/// <summary>Where else a piece is. Without a set it is "In più".</summary>
/// <param name="Built">A built set: it has its pieces, but they cannot be taken until it is taken apart.</param>
public sealed record MissingSource(int? SetId, bool Built, int Normal, int Spare, int Minifig);

/// <param name="Missing">Normal pieces to get, those in the tray taken away.</param>
/// <param name="Tray">How many of the tray are for these sets.</param>
/// <param name="BricklinkId">Empty when the part or the color has no BrickLink code.</param>
/// <param name="Targets">The sets that need it, the first to get it first.</param>
public sealed record MissingPiece(string PartNum, string Name, int ColorId, string ColorName, string? ImageUrl,
    string? BricklinkId, int? BricklinkColor, int Missing, int Tray, IReadOnlyList<MissingSet> Targets, IReadOnlyList<MissingSource> Sources);

/// <param name="Sets">All the sets to be sorted, to choose which one to look at.</param>
/// <param name="Tray">Pieces left out of the list because they are in the tray.</param>
/// <param name="BricklinkFiles">How many files the BrickLink list is split into.</param>
public sealed record MissingList(IReadOnlyList<MissingSet> Sets, IReadOnlyList<MissingPiece> Pieces, int Tray, int BricklinkFiles);

public static class MissingQueries
{
    /// <param name="setId">Only one set. Empty for all those to be sorted.</param>
    public static async Task<MissingList> MissingAsync(this AppDbContext db, int? setId, CancellationToken cancel)
    {
        var needs = await db.NeedsAsync(null, cancel);
        var toSort = (await db.SummariesAsync(null, 0, cancel)).Where(s => s.Status == SetStatus.ToSort).ToList();
        var totals = toSort.ToDictionary(s => s.Id, _ => 0);
        var rows = new List<(PieceId Piece, int Tray, List<MissingSet> Targets)>();
        var inTray = 0;
        foreach (var piece in needs.Pieces)
        {
            var state = needs.State(piece);
            if (state.Missing == 0) continue;
            // The tray pieces belong to no set yet: the rule says which ones they are for.
            var shares = state.Tray == 0 ? [] : needs.Assign(piece, state.Tray, toSort).Allocations
                .Where(a => a.SetId is not null && a.Kind == PieceKind.Normal).ToDictionary(a => a.SetId!.Value, a => a.Quantity);
            var targets = needs.Assign(piece, state.Missing, toSort).Allocations
                .Where(a => a.SetId is not null && a.Kind == PieceKind.Normal)
                .Select(a => new MissingSet(a.SetId!.Value, a.Quantity - shares.GetValueOrDefault(a.SetId.Value)))
                .Where(t => t.Missing > 0).ToList();
            foreach (var t in targets) totals[t.SetId] += t.Missing;
            if (setId is { } only) targets = targets.Where(t => t.SetId == only).ToList();
            var tray = setId is { } one ? shares.GetValueOrDefault(one) : shares.Values.Sum();
            inTray += tray;
            if (targets.Count > 0) rows.Add((piece, tray, targets));
        }

        var partNums = rows.Select(r => r.Piece.PartNum).Distinct().ToList();
        var colorIds = rows.Select(r => r.Piece.ColorId).Distinct().ToList();
        var sources = await db.SourcesAsync(partNums, setId, cancel);
        var names = await db.Parts.Where(p => partNums.Contains(p.PartNum)).ToDictionaryAsync(p => p.PartNum, p => p.Name, cancel);
        var colors = await db.Colors.Where(c => colorIds.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.Name, cancel);
        var images = (await db.SetParts.Where(p => partNums.Contains(p.PartNum) && colorIds.Contains(p.ColorId) && p.ImageUrl != null)
            .GroupBy(p => new { p.PartNum, p.ColorId }).Select(g => new { g.Key, Url = g.Min(p => p.ImageUrl) })
            .ToListAsync(cancel)).ToDictionary(g => new PieceId(g.Key.PartNum, g.Key.ColorId), g => g.Url);
        var codes = (await db.PartAliases.Where(a => a.IsExport && partNums.Contains(a.PartNum)).OrderBy(a => a.BricklinkId).ToListAsync(cancel))
            .GroupBy(a => a.PartNum).ToDictionary(g => g.Key, g => g.First().BricklinkId);
        var colorCodes = await db.ColorAliases.Where(a => colorIds.Contains(a.ColorId)).ToDictionaryAsync(a => a.ColorId, a => a.BricklinkColorId, cancel);

        var pieces = rows.Select(r =>
        {
            // Without both codes the piece cannot go in the list: it is never guessed.
            var code = codes.GetValueOrDefault(r.Piece.PartNum);
            int? color = colorCodes.TryGetValue(r.Piece.ColorId, out var c) ? c : null;
            var complete = code is not null && color is not null;
            return new MissingPiece(r.Piece.PartNum, names[r.Piece.PartNum], r.Piece.ColorId, colors[r.Piece.ColorId], images.GetValueOrDefault(r.Piece),
                complete ? code : null, complete ? color : null, r.Targets.Sum(t => t.Missing), r.Tray, r.Targets, sources[r.Piece].ToList());
        }).OrderByDescending(p => p.Missing).ThenBy(p => p.Name, StringComparer.Ordinal).ThenBy(p => p.PartNum, StringComparer.Ordinal).ThenBy(p => p.ColorId).ToList();

        return new([.. toSort.Select(s => new MissingSet(s.Id, totals[s.Id]))], pieces, inTray, BrickLinkList.Files(pieces.ToBrickLink()).Count);
    }

    public static IEnumerable<BrickLinkItem> ToBrickLink(this IEnumerable<MissingPiece> pieces) =>
        pieces.Where(p => p.BricklinkId is not null).Select(p => new BrickLinkItem(p.BricklinkId!, p.BricklinkColor!.Value, p.Missing));

    /// <summary>"In più" first, which costs nothing, then the sets to be sorted, then the built ones.</summary>
    private static async Task<ILookup<PieceId, MissingSource>> SourcesAsync(this AppDbContext db, List<string> partNums, int? except, CancellationToken cancel)
    {
        var extra = await db.Movements.Where(m => m.Place == Place.Extra && partNums.Contains(m.PartNum))
            .GroupBy(m => new { m.PartNum, m.ColorId }).Select(g => new { g.Key, Quantity = g.Sum(m => m.Quantity) })
            .Where(g => g.Quantity > 0).ToListAsync(cancel);
        var bins = await db.Movements
            .Where(m => m.Place == Place.Bin && m.OwnedSet!.RemovedAt == null && m.OwnedSet.Status == SetStatus.ToSort && partNums.Contains(m.PartNum))
            .GroupBy(m => new { Id = m.OwnedSetId!.Value, m.PartNum, m.ColorId, m.Kind })
            .Select(g => new { g.Key, Quantity = g.Sum(m => m.Quantity) })
            .Where(g => g.Quantity > 0).ToListAsync(cancel);
        // A built set is complete. Its spares may be anywhere.
        var built = await db.OwnedSets.Where(s => s.RemovedAt == null && s.Status == SetStatus.Built)
            .Join(db.SetParts.Where(p => (p.Kind == PieceKind.Normal || p.Kind == PieceKind.Minifig) && partNums.Contains(p.PartNum)),
                s => s.SetNum, p => p.SetNum, (s, p) => new { s.Id, p.PartNum, p.ColorId, p.Kind, p.Quantity })
            .ToListAsync(cancel);

        var all = extra.Select(e => (Piece: new PieceId(e.Key.PartNum, e.Key.ColorId), Source: new MissingSource(null, false, e.Quantity, 0, 0)))
            .Concat(bins.GroupBy(b => (b.Key.Id, Piece: new PieceId(b.Key.PartNum, b.Key.ColorId))).OrderBy(g => g.Key.Id)
                .Select(g => (Piece: g.Key.Piece, Source: new MissingSource(g.Key.Id, false,
                    g.Where(b => b.Key.Kind == PieceKind.Normal).Sum(b => b.Quantity),
                    g.Where(b => b.Key.Kind == PieceKind.Spare).Sum(b => b.Quantity),
                    g.Where(b => b.Key.Kind == PieceKind.Minifig).Sum(b => b.Quantity)))))
            .Concat(built.GroupBy(b => (b.Id, Piece: new PieceId(b.PartNum, b.ColorId))).OrderBy(g => g.Key.Id)
                .Select(g => (Piece: g.Key.Piece, Source: new MissingSource(g.Key.Id, true,
                    g.Where(b => b.Kind == PieceKind.Normal).Sum(b => b.Quantity), 0,
                    g.Where(b => b.Kind == PieceKind.Minifig).Sum(b => b.Quantity)))));
        return all.Where(s => except is null || s.Source.SetId != except).ToLookup(s => s.Piece, s => s.Source);
    }
}
