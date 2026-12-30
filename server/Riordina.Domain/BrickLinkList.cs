using System.Security;
using System.Text;

namespace Riordina.Domain;

public sealed record BrickLinkItem(string ItemId, int Color, int Quantity);

/// <summary>The XML of a BrickLink wanted list. The format is in docs/external-services.md.</summary>
public static class BrickLinkList
{
    public const int MaxBytes = 204_800;

    private const string Start = "<INVENTORY>\n";
    private const string End = "</INVENTORY>\n";

    /// <summary>One or more files, none larger than <paramref name="maxBytes"/>. Without an XML declaration: BrickLink refuses it.</summary>
    public static List<string> Files(IEnumerable<BrickLinkItem> items, int maxBytes = MaxBytes)
    {
        var files = new List<string>();
        var text = new StringBuilder(Start);
        var size = Start.Length + End.Length;
        // Different parts can have the same code: BrickLink would add them up, but one line is clearer.
        foreach (var item in items.GroupBy(i => (i.ItemId, i.Color)).OrderBy(g => g.Key.ItemId, StringComparer.Ordinal).ThenBy(g => g.Key.Color))
        {
            var line = $"<ITEM><ITEMTYPE>P</ITEMTYPE><ITEMID>{SecurityElement.Escape(item.Key.ItemId)}</ITEMID>" +
                $"<COLOR>{item.Key.Color}</COLOR><MINQTY>{item.Sum(i => i.Quantity)}</MINQTY></ITEM>\n";
            var bytes = Encoding.UTF8.GetByteCount(line);
            if (size + bytes > maxBytes && text.Length > Start.Length) Close();
            text.Append(line);
            size += bytes;
        }
        if (text.Length > Start.Length) Close();
        return files;

        void Close()
        {
            files.Add(text.Append(End).ToString());
            text.Clear().Append(Start);
            size = Start.Length + End.Length;
        }
    }
}
