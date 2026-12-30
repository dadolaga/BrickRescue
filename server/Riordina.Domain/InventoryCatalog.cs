namespace Riordina.Domain;

/// <summary>A row of a Rebrickable inventory.</summary>
public readonly record struct InventoryLine(string PartNum, int ColorId, int Quantity, bool IsSpare, string? ImageUrl);

/// <summary>A minifigure or a set contained in an inventory. <paramref name="Num"/> is its own number.</summary>
public readonly record struct InventoryChild(string Num, int Quantity);

public readonly record struct SetPiece(string PartNum, int ColorId, PieceKind Kind);

public sealed record SetPieceAmount(int Quantity, string? ImageUrl);

public sealed record SetContents(IReadOnlyDictionary<SetPiece, SetPieceAmount> Pieces, int MinifigCount);

/// <summary>Turns the Rebrickable inventories into the list of pieces of a set.</summary>
public sealed class InventoryCatalog
{
    private const int MaxDepth = 10;

    private readonly Dictionary<string, (int Id, int Version)> _current = [];
    private readonly Dictionary<int, List<InventoryLine>> _lines = [];
    private readonly Dictionary<int, List<InventoryChild>> _minifigs = [];
    private readonly Dictionary<int, List<InventoryChild>> _sets = [];
    private readonly HashSet<string> _stickers;
    private HashSet<int>? _currentIds;

    /// <param name="stickerParts">Parts of the "Stickers" category.</param>
    public InventoryCatalog(IEnumerable<string> stickerParts) => _stickers = stickerParts.ToHashSet();

    /// <summary>Add all the inventories first: only the highest version of each set is used.</summary>
    public void AddInventory(int id, int version, string num)
    {
        if (_currentIds is not null) throw new InvalidOperationException("Inventories must be added before their contents.");
        if (!_current.TryGetValue(num, out var known) || version > known.Version) _current[num] = (id, version);
    }

    public bool HasInventory(string num) => _current.ContainsKey(num);

    public void AddLine(int inventoryId, InventoryLine line) => Add(_lines, inventoryId, line);
    public void AddMinifig(int inventoryId, InventoryChild minifig) => Add(_minifigs, inventoryId, minifig);
    public void AddSet(int inventoryId, InventoryChild set) => Add(_sets, inventoryId, set);

    /// <summary>All the pieces of a set, including those of its minifigures and of the sets it contains.</summary>
    public SetContents Expand(string setNum)
    {
        var pieces = new Dictionary<SetPiece, SetPieceAmount>();
        var minifigs = 0;
        Visit(setNum, 1, false, 0);
        return new SetContents(pieces, minifigs);

        void Visit(string num, int multiplier, bool insideMinifig, int depth)
        {
            if (depth > MaxDepth) throw new InvalidDataException($"The inventory of {setNum} contains itself.");
            if (!_current.TryGetValue(num, out var inventory)) return;

            foreach (var line in Of(_lines, inventory.Id))
            {
                var kind = line.IsSpare ? PieceKind.Spare
                    : _stickers.Contains(line.PartNum) ? PieceKind.Sticker
                    : insideMinifig ? PieceKind.Minifig
                    : PieceKind.Normal;
                var key = new SetPiece(line.PartNum, line.ColorId, kind);
                var known = pieces.GetValueOrDefault(key);
                pieces[key] = new SetPieceAmount((known?.Quantity ?? 0) + line.Quantity * multiplier, known?.ImageUrl ?? line.ImageUrl);
            }
            foreach (var minifig in Of(_minifigs, inventory.Id))
            {
                minifigs += minifig.Quantity * multiplier;
                Visit(minifig.Num, multiplier * minifig.Quantity, true, depth + 1);
            }
            foreach (var set in Of(_sets, inventory.Id))
                Visit(set.Num, multiplier * set.Quantity, insideMinifig, depth + 1);
        }
    }

    private void Add<T>(Dictionary<int, List<T>> target, int inventoryId, T item)
    {
        // The rows of the old versions are never read: skipping them saves memory.
        _currentIds ??= _current.Values.Select(i => i.Id).ToHashSet();
        if (!_currentIds.Contains(inventoryId)) return;
        if (!target.TryGetValue(inventoryId, out var list)) target[inventoryId] = list = [];
        list.Add(item);
    }

    private static List<T> Of<T>(Dictionary<int, List<T>> source, int inventoryId) =>
        source.TryGetValue(inventoryId, out var list) ? list : [];
}
