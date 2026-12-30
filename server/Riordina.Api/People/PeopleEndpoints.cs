using Microsoft.EntityFrameworkCore;
using Riordina.Api.Data;
using Riordina.Api.Live;

namespace Riordina.Api.People;

public sealed record AddPersonRequest(string? Name);

public sealed record PersonDto(int Id, string Name);

/// <param name="SetId">Empty when the piece is looked for in all the sets.</param>
public sealed record ClaimRequest(int PersonId, int? SetId, string? PartNum, int ColorId);

public sealed record ClaimDto(int Id, int PersonId, int? SetId, string PartNum, int ColorId);

public static class PeopleEndpoints
{
    private const int MaxName = 30;

    /// <summary>"Lo cerco io" ends after this time without activity by that person on that piece.</summary>
    public static readonly TimeSpan ClaimLife = TimeSpan.FromMinutes(10);

    public static void MapPeople(this RouteGroupBuilder api)
    {
        api.MapGet("/people", async (AppDbContext db, CancellationToken cancel) =>
            await db.People.OrderBy(p => p.Name.ToLower()).Select(p => new PersonDto(p.Id, p.Name)).ToListAsync(cancel));

        // Writing a name that already exists means being that person.
        api.MapPost("/people", async (AddPersonRequest request, AppDbContext db, CancellationToken cancel) =>
        {
            var name = string.Join(' ', (request.Name ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
            if (name.Length is 0 or > MaxName || name.Any(char.IsControl)) return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (await db.People.SingleOrDefaultAsync(p => p.Name.ToLower() == name.ToLower(), cancel) is { } known)
                return Results.Ok(new PersonDto(known.Id, known.Name));
            var person = new Person { Name = name };
            db.People.Add(person);
            await db.SaveChangesAsync(cancel);
            await transaction.CommitAsync(cancel);
            return Results.Created($"/api/people/{person.Id}", new PersonDto(person.Id, person.Name));
        });

        api.MapGet("/claims", async (AppDbContext db, CancellationToken cancel) =>
            await db.SearchClaims.Where(c => c.ExpiresAt > DateTime.UtcNow && (c.OwnedSet == null || c.OwnedSet.RemovedAt == null))
                .OrderBy(c => c.Id)
                .Select(c => new ClaimDto(c.Id, c.PersonId, c.OwnedSetId, c.PartNum, c.ColorId)).ToListAsync(cancel));

        api.MapPut("/claims", async (ClaimRequest request, AppDbContext db, LiveUpdates live, Presence presence, CancellationToken cancel) =>
        {
            if (request.PartNum is not { } partNum) return Errors.Invalid("invalid_data");

            await using var transaction = await db.Database.BeginTransactionAsync(cancel);
            await db.LockChangesAsync(cancel);
            if (!await db.People.AnyAsync(p => p.Id == request.PersonId, cancel)) return Errors.NotFound("person_not_found");
            var sets = db.OwnedSets.Where(s => s.RemovedAt == null && (request.SetId == null ? s.Status == SetStatus.ToSort : s.Id == request.SetId));
            if (request.SetId is not null && !await sets.AnyAsync(cancel)) return Errors.NotFound("set_not_found");
            if (!await db.SetParts.AnyAsync(p => sets.Any(s => s.SetNum == p.SetNum) && p.PartNum == partNum && p.ColorId == request.ColorId, cancel))
                return Errors.NotFound("piece_not_found");

            await db.SearchClaims.Where(c => c.ExpiresAt <= DateTime.UtcNow).ExecuteDeleteAsync(cancel);
            // Only one person at a time looks for a piece of a set, or of the list of all the sets.
            if (presence.IsHeldByOther(request.PersonId, request.SetId, partNum, request.ColorId)
                || await db.SearchClaims.AnyAsync(c => c.PersonId != request.PersonId && c.OwnedSetId == request.SetId
                    && c.PartNum == partNum && c.ColorId == request.ColorId, cancel))
                return Errors.Conflict("piece_taken");
            var claim = await db.SearchClaims.SingleOrDefaultAsync(c => c.PersonId == request.PersonId && c.OwnedSetId == request.SetId
                && c.PartNum == partNum && c.ColorId == request.ColorId, cancel);
            if (claim is null)
            {
                claim = new() { PersonId = request.PersonId, OwnedSetId = request.SetId, PartNum = partNum, ColorId = request.ColorId };
                db.SearchClaims.Add(claim);
            }
            claim.ExpiresAt = DateTime.UtcNow + ClaimLife;
            await db.SaveChangesAsync(cancel);
            await transaction.CommitAsync(cancel);
            live.ClaimsChanged();
            return Results.Ok(new ClaimDto(claim.Id, claim.PersonId, claim.OwnedSetId, claim.PartNum, claim.ColorId));
        });

        api.MapDelete("/claims/{id:int}", async (int id, AppDbContext db, LiveUpdates live, CancellationToken cancel) =>
        {
            await db.SearchClaims.Where(c => c.Id == id).ExecuteDeleteAsync(cancel);
            live.ClaimsChanged();
            return Results.NoContent();
        });
    }
}
