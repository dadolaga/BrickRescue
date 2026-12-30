namespace Riordina.Domain;

/// <summary>A set to be sorted, and what it still needs of one piece.</summary>
/// <param name="BinNumber">Its order number, for when everything else is tied.</param>
/// <param name="Expected">Normal pieces of the whole set.</param>
/// <param name="Found">Normal pieces already in its container.</param>
/// <param name="Normal">Units of the piece still missing.</param>
/// <param name="Spare">Units listed as spares and not found yet.</param>
/// <param name="Minifig">Units used by its minifigures and not put in the container yet.</param>
public sealed record SetNeed(int SetId, int BinNumber, int Expected, int Found, int Normal, int Spare, int Minifig);

/// <param name="SetId">Empty for "In più".</param>
public sealed record Allocation(int? SetId, PieceKind Kind, int Quantity);

/// <param name="Quantity">How many of the pieces to choose for fit in this set. The others go to "In più".</param>
public sealed record MinifigChoice(int SetId, int Quantity);

/// <param name="ToChoose">Pieces for which the person must pick one of <paramref name="Choices"/>, or "In più".</param>
public sealed record Assignment(IReadOnlyList<Allocation> Allocations, int ToChoose, IReadOnlyList<MinifigChoice> Choices);

/// <summary>Where the pieces go. The rule is in docs/domain-rules.md.</summary>
public static class AssignmentRule
{
    public static Assignment Assign(int quantity, IEnumerable<SetNeed> sets)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(quantity);
        var order = sets.Order(Comparer<SetNeed>.Create(Compare)).ToList();
        var allocations = new List<Allocation>();
        var left = quantity;
        Give(PieceKind.Normal, s => s.Normal);
        Give(PieceKind.Spare, s => s.Spare);
        if (left == 0) return new(allocations, 0, []);

        // Nobody can tell which minifigure a piece comes from: the person chooses.
        var choices = order.Where(s => s.Minifig > 0).Select(s => new MinifigChoice(s.SetId, Math.Min(left, s.Minifig))).ToList();
        if (choices.Count > 0) return new(allocations, left, choices);
        allocations.Add(new(null, PieceKind.Normal, left));
        return new(allocations, 0, []);

        void Give(PieceKind kind, Func<SetNeed, int> need)
        {
            foreach (var set in order)
            {
                var given = Math.Min(left, need(set));
                if (given <= 0) continue;
                allocations.Add(new(set.SetId, kind, given));
                left -= given;
            }
        }
    }

    /// <summary>The highest percentage first, then the smallest set, then the lowest order number.</summary>
    private static int Compare(SetNeed a, SetNeed b)
    {
        // Whole numbers: rounded percentages would make different sets look the same.
        var (foundA, expectedA) = Share(a);
        var (foundB, expectedB) = Share(b);
        var byPercentage = (foundB * expectedA).CompareTo(foundA * expectedB);
        if (byPercentage != 0) return byPercentage;
        var bySize = a.Expected.CompareTo(b.Expected);
        return bySize != 0 ? bySize : a.BinNumber.CompareTo(b.BinNumber);
    }

    /// <summary>A set without normal pieces has no percentage: it counts as 0%.</summary>
    private static (long Found, long Expected) Share(SetNeed set) => set.Expected > 0 ? (set.Found, set.Expected) : (0, 1);
}
