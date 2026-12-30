using Riordina.Domain;

namespace Riordina.Tests;

public class SimilarColorsTests
{
    // From the test data published with the formula (Sharma, Wu, Dalal, 2005).
    [Theory]
    [InlineData(50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425)]
    [InlineData(50, 0, 0, 50, -1, 2, 2.3669)]
    [InlineData(50, 2.49, -0.001, 50, -2.49, 0.0011, 7.2195)]
    [InlineData(50, 2.5, 0, 73, 25, -18, 27.1492)]
    [InlineData(60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644)]
    [InlineData(22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373)]
    [InlineData(2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082)]
    public void Distance_follows_the_published_data(double l1, double a1, double b1, double l2, double a2, double b2, double expected)
    {
        Assert.Equal(expected, SimilarColors.Distance((l1, a1, b1), (l2, a2, b2)), 4);
        Assert.Equal(expected, SimilarColors.Distance((l2, a2, b2), (l1, a1, b1)), 4);
    }

    [Fact]
    public void Similar_colors_are_close_and_have_the_same_transparency()
    {
        var similar = SimilarColors.Find([
            new(4, "C91A09", false), new(320, "720E0F", false), new(484, "A95500", false), new(1, "0055BF", false), new(36, "C91A09", true),
        ]);
        Assert.DoesNotContain(1, similar[4]);
        Assert.DoesNotContain(36, similar[4]);
        Assert.Contains(320, similar[4]);
        Assert.Empty(similar[1]);
    }
}
