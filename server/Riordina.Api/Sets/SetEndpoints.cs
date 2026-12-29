using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Domain;

namespace Riordina.Api.Sets;

public sealed record AddSetRequest(string? SetNum, SetStatus? Status);

/// <summary>Only the fields that are present change.</summary>
public sealed record ChangeSetRequest(SetStatus? Status, bool? HasInstructions, bool? HasStickers, bool? HasBox);

public sealed record SetSummary(int Id, string SetNum, string Name, int Year, string? ImageUrl, SetStatus Status, int? BinNumber,
    int Expected, bool HasInstructions, bool HasStickers, bool HasBox);

public sealed record SetPieceDto(string PartNum, string Name, string Category, int ColorId, PieceKind Kind, int Quantity, string? ImageUrl);

public sealed record ColorDto(int Id, string Name, string Rgb, bool IsTrans);

public sealed record SetDetails(SetSummary Set, int Minifigs, IReadOnlyList<SetPieceDto> Pieces, IReadOnlyList<ColorDto> Colors);

public static class SetEndpoints
{
    public static void MapSets(this RouteGroupBuilder api)
    {
        api.MapGet("/sets", async (AppDbContext db, CancellationToken cancel) =>
            await Summaries(db, db.OwnedSets.Where(s => s.RemovedAt == null)
                .OrderBy(s => s.BinNumber == null).ThenBy(s => s.BinNumber).ThenBy(s => s.Id)).ToListAsync(cancel));

        api.MapPost("/sets", async (AddSetRequest request, AppDbContext db, CancellationToken cancel) =>
        {
            if (string.IsNullOrWhiteSpace(request.SetNum) || request.Status is not { } status) return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (!await db.CatalogSets.AnyAsync(s => s.SetNum == request.SetNum, cancel)) return Errors.NotFound("set_not_found");

            var set = new OwnedSet
            {
                SetNum = request.SetNum, Status = status, CreatedAt = DateTime.UtcNow,
                BinNumber = status == SetStatus.ToSort ? BinNumbers.LowestFree(await db.UsedBinsAsync(cancel)) : null,
            };
            db.OwnedSets.Add(set);
            await db.SaveChangesAsync(cancel);
            await transaction.CommitAsync(cancel);
            return Results.Created($"/api/sets/{set.Id}", await SummaryAsync(db, set.Id, cancel));
        });

        api.MapGet("/sets/{id:int}", async (int id, AppDbContext db, CancellationToken cancel) =>
        {
            if (await SummaryAsync(db, id, cancel) is not { } set) return Errors.NotFound("set_not_found");

            var pieces = await db.SetParts.Where(p => p.SetNum == set.SetNum)
                .OrderBy(p => p.Part!.Category).ThenBy(p => p.Part!.Name).ThenBy(p => p.PartNum)
                .Select(p => new SetPieceDto(p.PartNum, p.Part!.Name, p.Part.Category, p.ColorId, p.Kind, p.Quantity, p.ImageUrl))
                .ToListAsync(cancel);
            var colorIds = pieces.Select(p => p.ColorId).Distinct().ToList();
            var colors = await db.Colors.Where(c => colorIds.Contains(c.Id))
                .Select(c => new ColorDto(c.Id, c.Name, c.Rgb, c.IsTrans)).ToListAsync(cancel);
            var minifigs = await db.CatalogSets.Where(s => s.SetNum == set.SetNum).Select(s => s.NumMinifigs).SingleAsync(cancel);
            return Results.Ok(new SetDetails(set, minifigs, pieces, colors));
        });

        api.MapPatch("/sets/{id:int}", async (int id, ChangeSetRequest request, AppDbContext db, CancellationToken cancel) =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await FindAsync(db, id, cancel) is not { } set) return Errors.NotFound("set_not_found");

            if (request.Status is { } status && status != set.Status)
            {
                set.Status = status;
                set.BinNumber = status == SetStatus.ToSort ? BinNumbers.LowestFree(await db.UsedBinsAsync(cancel)) : null;
            }
            set.HasInstructions = request.HasInstructions ?? set.HasInstructions;
            set.HasStickers = request.HasStickers ?? set.HasStickers;
            set.HasBox = request.HasBox ?? set.HasBox;
            await db.SaveChangesAsync(cancel);
            await transaction.CommitAsync(cancel);
            return Results.Ok(await SummaryAsync(db, id, cancel));
        });

        api.MapDelete("/sets/{id:int}", async (int id, AppDbContext db, CancellationToken cancel) =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await FindAsync(db, id, cancel) is not { } set) return Errors.NotFound("set_not_found");

            set.RemovedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(cancel);
            await transaction.CommitAsync(cancel);
            return Results.NoContent();
        });
    }

    public static Task<List<int>> UsedBinsAsync(this AppDbContext db, CancellationToken cancel) =>
        db.OwnedSets.Where(s => s.RemovedAt == null && s.BinNumber != null).Select(s => s.BinNumber!.Value).ToListAsync(cancel);

    private static Task<OwnedSet?> FindAsync(AppDbContext db, int id, CancellationToken cancel) =>
        db.OwnedSets.SingleOrDefaultAsync(s => s.Id == id && s.RemovedAt == null, cancel);

    private static Task<SetSummary?> SummaryAsync(AppDbContext db, int id, CancellationToken cancel) =>
        Summaries(db, db.OwnedSets.Where(s => s.Id == id && s.RemovedAt == null)).SingleOrDefaultAsync(cancel);

    private static IQueryable<SetSummary> Summaries(AppDbContext db, IQueryable<OwnedSet> sets) =>
        sets.Select(s => new SetSummary(s.Id, s.SetNum, s.Set!.Name, s.Set.Year, s.Set.ImageUrl, s.Status, s.BinNumber,
            db.SetParts.Where(p => p.SetNum == s.SetNum && p.Kind == PieceKind.Normal).Sum(p => p.Quantity),
            s.HasInstructions, s.HasStickers, s.HasBox));
}
