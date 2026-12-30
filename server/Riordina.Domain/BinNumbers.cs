namespace Riordina.Domain;

/// <summary>Every set to be sorted has an order number. People never see it: it breaks ties and keeps the list in order.</summary>
public static class BinNumbers
{
    /// <summary>The lowest number, starting from 1, that no set is using.</summary>
    public static int LowestFree(IEnumerable<int> used)
    {
        var taken = used.ToHashSet();
        var number = 1;
        while (taken.Contains(number)) number++;
        return number;
    }
}
