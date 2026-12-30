using Riordina.Domain;

namespace Riordina.Tests;

public class InventoryCatalogTests
{
    private readonly InventoryCatalog _catalog = new(["sticker1"]);

    private int Quantity(string set, string part, PieceKind kind, int color = 0) =>
        _catalog.Expand(set).Pieces.TryGetValue(new SetPiece(part, color, kind), out var amount) ? amount.Quantity : 0;

    [Fact]
    public void Uses_only_the_highest_version()
    {
        _catalog.AddInventory(10, 3, "a-1");
        _catalog.AddInventory(11, 2, "a-1");
        _catalog.AddLine(10, new("3001", 0, 5, false, null));
        _catalog.AddLine(11, new("3001", 0, 9, false, null));

        Assert.Equal(5, Quantity("a-1", "3001", PieceKind.Normal));
    }

    [Fact]
    public void Separates_normal_pieces_spares_and_stickers()
    {
        _catalog.AddInventory(1, 1, "a-1");
        _catalog.AddLine(1, new("3001", 0, 5, false, null));
        _catalog.AddLine(1, new("3001", 0, 1, true, null));
        _catalog.AddLine(1, new("sticker1", 0, 1, false, null));

        Assert.Equal(5, Quantity("a-1", "3001", PieceKind.Normal));
        Assert.Equal(1, Quantity("a-1", "3001", PieceKind.Spare));
        Assert.Equal(1, Quantity("a-1", "sticker1", PieceKind.Sticker));
        Assert.Equal(0, Quantity("a-1", "sticker1", PieceKind.Normal));
    }

    [Fact]
    public void Adds_equal_rows_and_keeps_the_first_image()
    {
        _catalog.AddInventory(1, 1, "a-1");
        _catalog.AddLine(1, new("3001", 0, 5, false, null));
        _catalog.AddLine(1, new("3001", 0, 2, false, "image"));
        _catalog.AddLine(1, new("3001", 4, 3, false, null));

        Assert.Equal(new SetPieceAmount(7, "image"), _catalog.Expand("a-1").Pieces[new SetPiece("3001", 0, PieceKind.Normal)]);
        Assert.Equal(3, Quantity("a-1", "3001", PieceKind.Normal, color: 4));
    }

    [Fact]
    public void Multiplies_the_pieces_of_minifigures()
    {
        _catalog.AddInventory(1, 1, "a-1");
        _catalog.AddInventory(2, 1, "fig-1");
        _catalog.AddMinifig(1, new("fig-1", 3));
        _catalog.AddLine(2, new("hand", 0, 2, false, null));

        Assert.Equal(6, Quantity("a-1", "hand", PieceKind.Minifig));
        Assert.Equal(0, Quantity("a-1", "hand", PieceKind.Normal));
        Assert.Equal(3, _catalog.Expand("a-1").MinifigCount);
    }

    [Fact]
    public void Expands_contained_sets_with_their_minifigures()
    {
        _catalog.AddInventory(1, 1, "pack-1");
        _catalog.AddInventory(2, 1, "a-1");
        _catalog.AddInventory(3, 1, "fig-1");
        _catalog.AddSet(1, new("a-1", 2));
        _catalog.AddLine(2, new("3001", 0, 5, false, null));
        _catalog.AddMinifig(2, new("fig-1", 1));
        _catalog.AddLine(3, new("hand", 0, 2, false, null));

        Assert.Equal(10, Quantity("pack-1", "3001", PieceKind.Normal));
        Assert.Equal(4, Quantity("pack-1", "hand", PieceKind.Minifig));
        Assert.Equal(2, _catalog.Expand("pack-1").MinifigCount);
    }

    [Fact]
    public void Stops_when_a_set_contains_itself()
    {
        _catalog.AddInventory(1, 1, "a-1");
        _catalog.AddSet(1, new("a-1", 1));

        Assert.Throws<InvalidDataException>(() => _catalog.Expand("a-1"));
    }

    [Fact]
    public void A_set_without_inventory_is_empty() => Assert.Empty(_catalog.Expand("none").Pieces);

    [Theory]
    [InlineData(new int[0], 1)]
    [InlineData(new[] { 1, 2, 3 }, 4)]
    [InlineData(new[] { 3, 1 }, 2)]
    [InlineData(new[] { 2 }, 1)]
    public void Picks_the_lowest_free_order_number(int[] used, int expected) => Assert.Equal(expected, BinNumbers.LowestFree(used));
}
