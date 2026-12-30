using Riordina.Domain;

namespace Riordina.Tests;

/// <summary>The cases listed in docs/domain-rules.md, plus the edges.</summary>
public class AssignmentTests
{
    private const int A = 1, B = 2, C = 3;

    private static SetNeed Set(int id, int expected, int found, int normal = 0, int spare = 0, int minifig = 0) =>
        new(id, id, expected, found, normal, spare, minifig);

    private static void AssertGoes(Assignment result, params (int? Set, PieceKind Kind, int Quantity)[] expected)
    {
        Assert.Equal(expected, result.Allocations.Select(a => (a.SetId, a.Kind, a.Quantity)));
        Assert.Equal(0, result.ToChoose);
        Assert.Empty(result.Choices);
    }

    [Fact]
    public void At_the_start_the_smaller_set_wins() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(A, 100, 0, 1), Set(B, 50, 0, 1), Set(C, 200, 0)]), (B, PieceKind.Normal, 1));

    [Fact]
    public void The_highest_percentage_wins() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(B, 50, 10, 1), Set(A, 100, 40, 1)]), (A, PieceKind.Normal, 1));

    [Fact]
    public void A_set_that_has_the_piece_is_skipped() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(A, 100, 40, 1), Set(B, 50, 10, 1), Set(C, 200, 180)]), (A, PieceKind.Normal, 1));

    [Fact]
    public void Needed_only_as_a_spare() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(A, 100, 100), Set(B, 50, 20, spare: 1)]), (B, PieceKind.Spare, 1));

    [Fact]
    public void Needed_by_no_one_goes_to_the_extra_container()
    {
        AssertGoes(AssignmentRule.Assign(3, [Set(A, 100, 100), Set(B, 50, 50)]), (null, PieceKind.Normal, 3));
        AssertGoes(AssignmentRule.Assign(1, []), (null, PieceKind.Normal, 1));
    }

    [Fact]
    public void Several_pieces_are_split() =>
        AssertGoes(AssignmentRule.Assign(6, [Set(B, 100, 31, 12), Set(A, 100, 77, 4)]), (A, PieceKind.Normal, 4), (B, PieceKind.Normal, 2));

    [Fact]
    public void Needs_come_before_spares_even_in_a_set_further_behind() =>
        AssertGoes(AssignmentRule.Assign(4, [Set(A, 100, 90, 1, spare: 1), Set(B, 100, 10, 1)]),
            (A, PieceKind.Normal, 1), (B, PieceKind.Normal, 1), (A, PieceKind.Spare, 1), (null, PieceKind.Normal, 1));

    [Fact]
    public void Percentages_are_not_rounded() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(A, 1000, 331, 1), Set(B, 1001, 332, 1)]), (B, PieceKind.Normal, 1));

    [Fact]
    public void With_the_same_percentage_and_size_the_lowest_order_number_wins() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(B, 100, 50, 1), Set(A, 100, 50, 1)]), (A, PieceKind.Normal, 1));

    [Fact]
    public void A_set_without_normal_pieces_counts_as_zero() =>
        AssertGoes(AssignmentRule.Assign(1, [Set(C, 0, 0, spare: 1), Set(B, 100, 0, spare: 1), Set(A, 100, 10, spare: 1)]), (A, PieceKind.Spare, 1));

    [Fact]
    public void For_minifigure_pieces_the_person_chooses()
    {
        var result = AssignmentRule.Assign(5, [Set(A, 100, 10, 1, minifig: 2), Set(B, 100, 50, minifig: 9)]);
        Assert.Equal([new Allocation(A, PieceKind.Normal, 1)], result.Allocations);
        Assert.Equal(4, result.ToChoose);
        Assert.Equal([new MinifigChoice(B, 4), new MinifigChoice(A, 2)], result.Choices);
    }
}
