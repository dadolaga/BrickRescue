using System.Globalization;

namespace Riordina.Domain;

public sealed record ColorSample(int Id, string Rgb, bool IsTrans);

/// <summary>Colors that are easily mixed up in the same bag.</summary>
public static class SimilarColors
{
    private const double MaxDistance = 20;
    private const int Max = 6;

    /// <summary>For each color the similar ones among those given, closest first.</summary>
    public static Dictionary<int, List<int>> Find(IReadOnlyCollection<ColorSample> colors)
    {
        var labs = colors.Select(c => (Color: c, Lab: ToLab(c.Rgb))).ToList();
        return labs.ToDictionary(a => a.Color.Id, a => labs
            .Where(b => b.Color.Id != a.Color.Id && b.Color.IsTrans == a.Color.IsTrans)
            .Select(b => (b.Color.Id, Distance: Distance(a.Lab, b.Lab)))
            .Where(b => b.Distance <= MaxDistance)
            .OrderBy(b => b.Distance).ThenBy(b => b.Id)
            .Take(Max).Select(b => b.Id).ToList());
    }

    /// <summary>From sRGB, for example "C91A09", to CIE Lab with the D65 white.</summary>
    public static (double L, double A, double B) ToLab(string rgb)
    {
        var value = int.Parse(rgb, NumberStyles.HexNumber, CultureInfo.InvariantCulture);
        double r = Linear(value >> 16 & 255), g = Linear(value >> 8 & 255), b = Linear(value & 255);
        var x = F((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
        var y = F(0.2126729 * r + 0.7151522 * g + 0.0721750 * b);
        var z = F((0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883);
        return (116 * y - 16, 500 * (x - y), 200 * (y - z));

        static double Linear(int channel) => channel / 255.0 is var c && c <= 0.04045 ? c / 12.92 : Math.Pow((c + 0.055) / 1.055, 2.4);
        static double F(double t) => t > 216.0 / 24389 ? Math.Cbrt(t) : (24389.0 / 27 * t + 16) / 116;
    }

    /// <summary>CIEDE2000: how different two colors look. The names are those of the formula.</summary>
    public static double Distance((double L, double A, double B) first, (double L, double A, double B) second)
    {
        var meanC = (Math.Sqrt(first.A * first.A + first.B * first.B) + Math.Sqrt(second.A * second.A + second.B * second.B)) / 2;
        var g = 0.5 * (1 - Math.Sqrt(Math.Pow(meanC, 7) / (Math.Pow(meanC, 7) + Math.Pow(25, 7))));
        double a1 = (1 + g) * first.A, a2 = (1 + g) * second.A;
        double c1 = Math.Sqrt(a1 * a1 + first.B * first.B), c2 = Math.Sqrt(a2 * a2 + second.B * second.B);
        double h1 = Hue(a1, first.B), h2 = Hue(a2, second.B);

        var gray = c1 * c2 == 0;
        var turn = gray ? 0 : h2 - h1 > 180 ? h2 - h1 - 360 : h2 - h1 < -180 ? h2 - h1 + 360 : h2 - h1;
        double deltaL = second.L - first.L, deltaC = c2 - c1, deltaH = 2 * Math.Sqrt(c1 * c2) * Sin(turn / 2);
        double l = (first.L + second.L) / 2, c = (c1 + c2) / 2;
        var h = gray ? h1 + h2 : Math.Abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;

        var t = 1 - 0.17 * Cos(h - 30) + 0.24 * Cos(2 * h) + 0.32 * Cos(3 * h + 6) - 0.20 * Cos(4 * h - 63);
        var sl = 1 + 0.015 * Math.Pow(l - 50, 2) / Math.Sqrt(20 + Math.Pow(l - 50, 2));
        double sc = 1 + 0.045 * c, sh = 1 + 0.015 * c * t;
        var rt = -Sin(60 * Math.Exp(-Math.Pow((h - 275) / 25, 2))) * 2 * Math.Sqrt(Math.Pow(c, 7) / (Math.Pow(c, 7) + Math.Pow(25, 7)));
        return Math.Sqrt(Math.Pow(deltaL / sl, 2) + Math.Pow(deltaC / sc, 2) + Math.Pow(deltaH / sh, 2) + rt * (deltaC / sc) * (deltaH / sh));

        static double Hue(double a, double b) => a == 0 && b == 0 ? 0 : (Math.Atan2(b, a) * 180 / Math.PI + 360) % 360;
        static double Sin(double degrees) => Math.Sin(degrees * Math.PI / 180);
        static double Cos(double degrees) => Math.Cos(degrees * Math.PI / 180);
    }
}
