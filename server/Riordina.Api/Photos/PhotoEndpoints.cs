using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Domain;

namespace Riordina.Api.Photos;

public sealed record RecognitionStatus(bool Available);

public static class PhotoEndpoints
{
    /// <summary>The app sends about 200 KB.</summary>
    private const int MaxBytes = 5_000_000;

    public static void MapPhotos(this RouteGroupBuilder api)
    {
        // The photo is the body of the request. It is not saved.
        api.MapPost("/recognitions", async (HttpRequest request, AppDbContext db, IPieceRecognizer recognizer, ILogger<RecognitionResponse> log, CancellationToken cancel) =>
        {
            using var body = new MemoryStream();
            await request.Body.CopyToAsync(body, cancel);
            if (JpegCleaner.Clean(body.ToArray()) is not { } jpeg) return Errors.Invalid("invalid_photo");
            try
            {
                return Results.Ok(await db.ProposeAsync(await recognizer.RecognizeAsync(jpeg, cancel), cancel));
            }
            catch (RecognitionUnavailableException e)
            {
                log.LogWarning(e, "No answer to a photo");
                return Errors.Unavailable("recognition_unavailable");
            }
        }).WithMetadata(new RequestSizeLimitAttribute(MaxBytes));

        api.MapGet("/recognitions/status", async (IPieceRecognizer recognizer, CancellationToken cancel) =>
            new RecognitionStatus(await recognizer.IsAvailableAsync(cancel)));
    }

    private static async Task<RecognitionResponse> ProposeAsync(this AppDbContext db, IReadOnlyList<RecognizedPiece> recognized, CancellationToken cancel)
    {
        var codes = recognized.Select(r => r.Code).ToList();
        var aliases = (await db.PartAliases.Where(a => codes.Contains(a.BricklinkId)).OrderByDescending(a => a.IsExport).ThenBy(a => a.PartNum)
            .Select(a => new { a.BricklinkId, a.PartNum }).ToListAsync(cancel)).ToLookup(a => a.BricklinkId, a => a.PartNum);
        var wanted = aliases.SelectMany(a => a).SelectMany(MoldVariants.PossibleCodes).Distinct().ToList();
        var catalog = await db.Parts.Where(p => wanted.Contains(p.PartNum))
            .Select(p => new
            {
                p.PartNum, p.Name,
                ImageUrl = db.SetParts.Where(s => s.PartNum == p.PartNum && s.ImageUrl != null).Select(s => s.ImageUrl).FirstOrDefault(),
            })
            .ToDictionaryAsync(p => p.PartNum, p => (p.Name, p.ImageUrl), cancel);
        var inSets = (await db.OwnedSets.Where(s => s.RemovedAt == null && s.Status == SetStatus.ToSort)
            .Join(db.SetParts.Where(p => p.Kind != PieceKind.Sticker && wanted.Contains(p.PartNum)), s => s.SetNum, p => p.SetNum, (_, p) => p.PartNum)
            .Distinct().ToListAsync(cancel)).ToHashSet();
        return Proposals.Build(recognized, aliases, catalog, inSets);
    }
}
