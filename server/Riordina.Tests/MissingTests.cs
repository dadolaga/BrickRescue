using System.Xml.Linq;
using Riordina.Domain;

namespace Riordina.Tests;

public sealed class MissingTests
{
    [Fact]
    public void The_list_has_one_item_for_each_code_and_color()
    {
        var files = BrickLinkList.Files([new("3001", 5, 4), new("3010", 1, 2), new("3010", 1, 3), new("3001", 11, 1)]);
        var items = XDocument.Parse(Assert.Single(files)).Root!.Elements("ITEM").ToList();
        Assert.Equal(3, items.Count);
        Assert.Equal(["P", "3010", "1", "5"], items[2].Elements().Select(e => e.Value));
        Assert.Equal(["ITEMTYPE", "ITEMID", "COLOR", "MINQTY"], items[0].Elements().Select(e => e.Name.LocalName));
        Assert.StartsWith("<INVENTORY>", files[0]);
    }

    [Fact]
    public void A_large_list_is_split_and_every_file_is_complete()
    {
        var files = BrickLinkList.Files(Enumerable.Range(1000, 100).Select(n => new BrickLinkItem($"{n}", 1, 1)), maxBytes: 1000);
        Assert.True(files.Count > 1);
        Assert.All(files, f => Assert.True(f.Length <= 1000));
        Assert.Equal(100, files.Sum(f => XDocument.Parse(f).Root!.Elements("ITEM").Count()));
    }

    [Fact]
    public void Nothing_to_buy_gives_no_file() => Assert.Empty(BrickLinkList.Files([]));

    [Theory]
    [InlineData(2, 1, 5, 0, "Spare 1, Normal 1")]
    [InlineData(3, 0, 1, 2, "Normal 1, Minifig 2")]
    [InlineData(4, 1, 1, 1, "")]
    public void Spares_leave_first(int quantity, int spares, int normal, int minifigs, string expected) =>
        Assert.Equal(expected, string.Join(", ", Transfers.Take(quantity, spares, normal, minifigs).Select(t => $"{t.Kind} {t.Quantity}")));
}
