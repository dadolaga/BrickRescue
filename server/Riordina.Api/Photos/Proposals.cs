using Riordina.Domain;

namespace Riordina.Api.Photos;

/// <param name="InSets">A set to be sorted uses it, in some color.</param>
public sealed record ProposedPart(string PartNum, string Name, string? ImageUrl, bool InSets);

/// <param name="Variants">More than one when they are almost identical: the person must look at the difference.</param>
public sealed record Proposal(IReadOnlyList<ProposedPart> Variants);

/// <summary>A code with no part in our catalog. It is shown, never guessed.</summary>
public sealed record UnknownCode(string Code, string Name, string? ImageUrl);

public sealed record RecognitionResponse(IReadOnlyList<Proposal> Proposals, IReadOnlyList<UnknownCode> Unknown);

/// <summary>From the codes of the recognizer to the pieces of the catalog.</summary>
public static class Proposals
{
    private const int MaxVariants = 4;
    private const int MaxUnknown = 3;

    /// <param name="recognized">The best first.</param>
    /// <param name="aliases">Parts of each BrickLink code. Often more than one.</param>
    /// <param name="catalog">The parts of those codes and their variants, with name and image.</param>
    /// <param name="inSets">Parts used by the sets to be sorted.</param>
    public static RecognitionResponse Build(IReadOnlyList<RecognizedPiece> recognized, ILookup<string, string> aliases,
        IReadOnlyDictionary<string, (string Name, string? ImageUrl)> catalog, IReadOnlySet<string> inSets)
    {
        var families = catalog.Keys.ToLookup(MoldVariants.Family);
        var groups = new List<List<string>>();
        var unknown = new List<UnknownCode>();
        foreach (var piece in recognized)
        {
            var parts = aliases[piece.Code].Where(catalog.ContainsKey).ToList();
            if (parts.Count == 0)
            {
                unknown.Add(new(piece.Code, piece.Name, piece.ImageUrl));
                continue;
            }
            // The variants that were not recognized matter only if a set needs one of them.
            var variants = parts.SelectMany(p => families[MoldVariants.Family(p)]).Distinct().ToList();
            if (variants.Any(inSets.Contains)) parts = [.. parts.Union(variants)];
            var same = groups.Find(g => g.Any(p => parts.Any(q => MoldVariants.Family(p) == MoldVariants.Family(q))));
            if (same is null) groups.Add(parts);
            else same.AddRange(parts.Except(same));
        }

        // The sort keeps the order of the recognizer. The pieces of the sets come first.
        var proposals = groups
            .Select(g => new Proposal([.. g.OrderByDescending(inSets.Contains).Take(MaxVariants)
                .Select(p => new ProposedPart(p, catalog[p].Name, catalog[p].ImageUrl, inSets.Contains(p)))]))
            .OrderByDescending(p => p.Variants[0].InSets).ToList();
        return new(proposals, [.. unknown.Take(MaxUnknown)]);
    }
}
