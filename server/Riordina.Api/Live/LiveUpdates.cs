using Microsoft.AspNetCore.SignalR;
using Riordina.Api.Counting;
using Riordina.Api.Data;
using Riordina.Api.Sets;
using Riordina.Api.Sorting;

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
/// <param name="UndoneOperationId">What to take away from the lists of the last actions.</param>
public sealed record Change(long Revision, Guid? OperationId = null, OperationType? Type = null, int? PersonId = null, Guid? UndoneOperationId = null, int? RemovedSetId = null)
{
    public IReadOnlyList<PieceCount> Pieces { get; init; } = [];
    public IReadOnlyList<SetSummary> Sets { get; init; } = [];
    /// <summary>What has entered or left the tray.</summary>
    public IReadOnlyList<TrayMove> Tray { get; init; } = [];
    /// <summary>The moved pieces, across all the sets.</summary>
    public IReadOnlyList<PieceState> Parts { get; init; } = [];
    /// <summary>What to add to the last actions of each set. Empty for an undo.</summary>
    public IReadOnlyList<SetAction> Actions { get; init; } = [];
    /// <summary>What to add to the last actions of who sorts. Empty for a count and for an undo.</summary>
    public LogEntry? Log { get; init; }
}
