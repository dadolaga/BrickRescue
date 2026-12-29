namespace Riordina.Domain;

public static class BinNumbers
{
    /// <summary>The lowest container number, starting from 1, that no set is using.</summary>
    public static int LowestFree(IEnumerable<int> used)
    {
        var taken = used.ToHashSet();
        var number = 1;
        while (taken.Contains(number)) number++;
        return number;
    }
}
