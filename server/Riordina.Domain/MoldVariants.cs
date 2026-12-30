using System.Text.RegularExpressions;

namespace Riordina.Domain;

/// <summary>Almost identical pieces, such as 3069a and 3069b. They are never the same piece: a person has to tell them apart.</summary>
public static partial class MoldVariants
{
    /// <summary>What the variants of a mold have in common: "3069" for 3069, 3069a and 3069b. Printed parts are only like themselves.</summary>
    public static string Family(string partNum) => Plain().Match(partNum) is { Success: true } match ? match.Groups[1].Value : partNum;

    /// <summary>Every code a variant of this part could have. Not all of them exist.</summary>
    public static IEnumerable<string> PossibleCodes(string partNum)
    {
        var family = Family(partNum);
        return Plain().IsMatch(partNum) ? Enumerable.Range('a', 26).Select(letter => family + (char)letter).Prepend(family) : [partNum];
    }

    [GeneratedRegex("^([0-9]+)[a-z]?$")]
    private static partial Regex Plain();
}
