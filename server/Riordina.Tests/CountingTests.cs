using Riordina.Domain;

namespace Riordina.Tests;

public class CountingTests
{
    [Theory]
    [InlineData(10, 4, 6, CountRefusal.None)]
    [InlineData(10, 4, 7, CountRefusal.Full)]
    [InlineData(10, 10, 1, CountRefusal.Full)]
    [InlineData(10, 4, -4, CountRefusal.None)]
    [InlineData(10, 4, -5, CountRefusal.Empty)]
    [InlineData(10, 0, -1, CountRefusal.Empty)]
    public void Accepts_only_what_fits(int expected, int found, int delta, CountRefusal refusal) =>
        Assert.Equal(refusal, Counting.Check(expected, found, delta));

    [Fact]
    public void Pieces_beyond_a_reduced_need_can_only_be_taken_out()
    {
        Assert.Equal(0, Counting.Missing(3, 5));
        Assert.Equal(CountRefusal.Full, Counting.Check(3, 5, 1));
        Assert.Equal(CountRefusal.None, Counting.Check(3, 5, -1));
    }
}
