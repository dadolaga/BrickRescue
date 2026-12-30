namespace Riordina.Domain;

public static class Transfers
{
    /// <summary>
    /// What to take from a container to give some pieces to another set: the spares first, which leave the percentage as it is,
    /// then the normal pieces, then those of the minifigures.
    /// </summary>
    /// <returns>Empty when there are not enough.</returns>
    public static List<(PieceKind Kind, int Quantity)> Take(int quantity, int spares, int normal, int minifigs)
    {
        var taken = new List<(PieceKind, int)>();
        var left = quantity;
        foreach (var (kind, there) in new[] { (PieceKind.Spare, spares), (PieceKind.Normal, normal), (PieceKind.Minifig, minifigs) })
        {
            var now = Math.Min(left, there);
            if (now <= 0) continue;
            taken.Add((kind, now));
            left -= now;
        }
        return left == 0 ? taken : [];
    }
}
