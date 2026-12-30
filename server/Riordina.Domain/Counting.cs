namespace Riordina.Domain;

public enum CountRefusal
{
    None,
    /// <summary>More pieces than the set needs: someone else has probably just counted them.</summary>
    Full,
    /// <summary>Taking out pieces that are not there.</summary>
    Empty,
}

public static class Counting
{
    /// <summary>Never negative: a new catalog may expect fewer pieces than those already found.</summary>
    public static int Missing(int expected, int found) => Math.Max(0, expected - found);

    /// <summary>A change is accepted whole or refused, never cut down: people must see what was really saved.</summary>
    public static CountRefusal Check(int expected, int found, int delta) =>
        delta > 0 && delta > Missing(expected, found) ? CountRefusal.Full
        : delta < 0 && found + delta < 0 ? CountRefusal.Empty
        : CountRefusal.None;
}
