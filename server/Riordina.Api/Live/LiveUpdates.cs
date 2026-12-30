using Microsoft.AspNetCore.SignalR;
using Riordina.Api.Counting;
using Riordina.Api.Sets;

namespace Riordina.Api.Live;

/// <summary>
/// Tells every device what has changed, and numbers the changes. Answers and events travel separately and can arrive
/// in any order: the devices keep the numbers with the highest revision.
/// </summary>
public sealed class LiveUpdates(IHubContext<SortingHub> hub)
{
    // It starts from the clock, so that it keeps growing when the server restarts.
    private long _last = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private long _saved = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - 1;

    /// <summary>Everything up to this revision is in the database. Read it before reading the data.</summary>
    public long Current => Interlocked.Read(ref _saved);

    /// <summary>Call it while holding the lock on changes, so that revisions follow the order of the commits.</summary>
    public long Next() => Interlocked.Increment(ref _last);

    /// <summary>Call it after the commit.</summary>
    public void Saved(Change change)
    {
        long before;
        while ((before = Interlocked.Read(ref _saved)) < change.Revision)
            if (Interlocked.CompareExchange(ref _saved, change.Revision, before) == before) break;
        // The person who made the change does not wait for the devices of the others.
        _ = hub.Clients.All.SendAsync("SetUpdated", change);
    }

    public void ClaimsChanged() => _ = hub.Clients.All.SendAsync("ClaimsChanged");
}

/// <summary>Both the answer to who made a change and the event for all the others.</summary>
/// <param name="OperationId">The operation just saved. Empty when no pieces have moved.</param>
/// <param name="Action">What to add to the list of the last actions. Empty for an undo.</param>
/// <param name="UndoneOperationId">What to take away from that list.</param>
public sealed record Change(long Revision, Guid? OperationId = null, int? PersonId = null, SetAction? Action = null, Guid? UndoneOperationId = null, int? RemovedSetId = null)
{
    public IReadOnlyList<PieceCount> Pieces { get; init; } = [];
    public IReadOnlyList<SetSummary> Sets { get; init; } = [];
}
