using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Domain;

namespace Riordina.Api.Sets;

public sealed record AddSetRequest(string? SetNum, SetStatus? Status);

/// <summary>Only the fields that are present change.</summary>
public sealed record ChangeSetRequest(SetStatus? Status, bool? HasInstructions, bool? HasStickers, bool? HasBox);

public sealed record SetPieceDto(string PartNum, string Name, string Category, int ColorId, PieceKind Kind, int Quantity, int Found, string? ImageUrl);

public sealed record ColorDto(int Id, string Name, string Rgb, bool IsTrans);

public sealed record SetDetails(SetSummary Set, int Minifigs, IReadOnlyList<SetPieceDto> Pieces, IReadOnlyList<ColorDto> Colors);

public static class SetEndpoints
{
    public static void MapSets(this RouteGroupBuilder api)
    {
        api.MapGet("/sets", async (AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
            await db.SummariesAsync(null, live.Current, cancel));

        api.MapPost("/sets", async (AddSetRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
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
            return Results.Created($"/api/sets/{set.Id}", await SaveAsync(db, live, transaction, set.Id, cancel));
        });

        api.MapGet("/sets/{id:int}", async (int id, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            if (await db.SummaryAsync(id, live.Current, cancel) is not { } set) return Errors.NotFound("set_not_found");

            var found = (await db.BinContentsAsync(id, cancel)).ToDictionary(c => (c.PartNum, c.ColorId, c.Kind), c => c.Quantity);
            var pieces = (await db.SetParts.Where(p => p.SetNum == set.SetNum)
                .OrderBy(p => p.Part!.Category).ThenBy(p => p.Part!.Name).ThenBy(p => p.PartNum)
                .Select(p => new SetPieceDto(p.PartNum, p.Part!.Name, p.Part.Category, p.ColorId, p.Kind, p.Quantity, 0, p.ImageUrl))
                .ToListAsync(cancel))
                .ConvertAll(p => p with { Found = found.GetValueOrDefault((p.PartNum, p.ColorId, p.Kind)) });
            var colorIds = pieces.Select(p => p.ColorId).Distinct().ToList();
            var colors = await db.Colors.Where(c => colorIds.Contains(c.Id))
                .Select(c => new ColorDto(c.Id, c.Name, c.Rgb, c.IsTrans)).ToListAsync(cancel);
            var minifigs = await db.CatalogSets.Where(s => s.SetNum == set.SetNum).Select(s => s.NumMinifigs).SingleAsync(cancel);
            return Results.Ok(new SetDetails(set, minifigs, pieces, colors));
        });

        api.MapPatch("/sets/{id:int}", async (int id, ChangeSetRequest request, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.FindSetAsync(id, cancel) is not { } set) return Errors.NotFound("set_not_found");

            if (request.Status is { } status && status != set.Status)
            {
                set.Status = status;
                set.BinNumber = status == SetStatus.ToSort ? BinNumbers.LowestFree(await db.UsedBinsAsync(cancel)) : null;
            }
            set.HasInstructions = request.HasInstructions ?? set.HasInstructions;
            set.HasStickers = request.HasStickers ?? set.HasStickers;
            set.HasBox = request.HasBox ?? set.HasBox;
            await db.SaveChangesAsync(cancel);
            return Results.Ok(await SaveAsync(db, live, transaction, id, cancel));
        });

        api.MapDelete("/sets/{id:int}", async (int id, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.FindSetAsync(id, cancel) is not { } set) return Errors.NotFound("set_not_found");

            set.RemovedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(cancel);
            var revision = live.Next();
            await transaction.CommitAsync(cancel);
            live.Saved(new(revision, RemovedSetId: id));
            return Results.NoContent();
        });
    }

    private static async Task<SetSummary> SaveAsync(AppDbContext db, LiveUpdates live, IDbContextTransaction transaction, int id, CancellationToken cancel)
    {
        var revision = live.Next();
        var set = (await db.SummaryAsync(id, revision, cancel))!;
        await transaction.CommitAsync(cancel);
        live.Saved(new(revision) { Sets = [set] });
        return set;
    }
}
