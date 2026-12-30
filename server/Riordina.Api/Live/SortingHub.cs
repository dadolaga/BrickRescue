using Microsoft.AspNetCore.SignalR;
using Riordina.Api.People;
using Riordina.Domain;

namespace Riordina.Api.Live;

public sealed record PieceRef(string PartNum, int ColorId, PieceKind Kind);

/// <param name="PageId">One for each open page: the same person can use several devices. It stays the same after a reconnection.</param>
/// <param name="Piece">The piece they are on. Without a set, it is in the list of all the sets.</param>
/// <param name="Holds">They have been on it for more than a second: the others can no longer select it.</param>
public sealed record OnlinePerson(string PageId, int PersonId, int? SetId, PieceRef? Piece, bool Holds);

/// <summary>
/// Who is connected and who holds which piece. It lives in memory: when the server restarts, the devices connect again
/// and say it again.
/// </summary>
public sealed class Presence(IHubContext<SortingHub> hub)
{
    private static readonly TimeSpan HoldAfter = TimeSpan.FromSeconds(1);

    private sealed class Page
    {
        public required string ConnectionId { get; set; }
        public required OnlinePerson Person { get; set; }
        /// <summary>Changes every time they move to another piece.</summary>
        public long Visit { get; set; }
        public DateTime LastActive { get; set; }
    }

    private readonly Lock _lock = new();
    private readonly Dictionary<string, Page> _pages = [];
    private long _visits;

    /// <summary>Called when the page opens, when they move and when they count.</summary>
    public void Set(string connectionId, OnlinePerson person)
    {
        lock (_lock)
        {
            // Whoever holds a piece keeps it, even if the other device has not heard about it yet.
            if (person.Piece is not null && Others(person).Any(p => p.Person.Holds)) person = person with { Piece = null };

            _pages.TryGetValue(person.PageId, out var page);
            var moved = page is null || page.Person with { Holds = false } != person;
            if (page is null) _pages[person.PageId] = page = new() { ConnectionId = connectionId, Person = person };
            page.ConnectionId = connectionId;
            page.LastActive = DateTime.UtcNow;
            if (!moved) return;

            page.Person = person;
            page.Visit = ++_visits;
            if (person.Piece is not null) _ = HoldAsync(page, page.Visit);
            Send();
        }
    }

    public void Remove(string connectionId)
    {
        lock (_lock)
        {
            // After an interruption the page may already be back with another connection.
            if (_pages.FirstOrDefault(p => p.Value.ConnectionId == connectionId).Key is not { } pageId) return;
            _pages.Remove(pageId);
            Send();
        }
    }

    /// <summary>Whether someone else holds this piece of a set, or of the list of all the sets.</summary>
    public bool IsHeldByOther(int personId, int? setId, string partNum, int colorId)
    {
        lock (_lock)
            return _pages.Values.Any(p => p.Person.Holds && p.Person.PersonId != personId && p.Person.SetId == setId
                && p.Person.Piece!.PartNum == partNum && p.Person.Piece.ColorId == colorId);
    }

    /// <summary>After a second on the same piece it is theirs, until they leave it or do nothing for a while.</summary>
    private async Task HoldAsync(Page page, long visit)
    {
        await Task.Delay(HoldAfter);
        lock (_lock)
        {
            // Visits are in order of arrival: the first one to arrive holds the piece.
            var others = Others(page.Person).ToList();
            if (!IsStillThere(page, visit) || others.Any(p => p.Visit < visit)) return;
            page.Person = page.Person with { Holds = true };
            foreach (var other in others) Leave(other);
            Send();
        }
        for (var left = PeopleEndpoints.ClaimLife; left > TimeSpan.Zero;)
        {
            await Task.Delay(left);
            lock (_lock)
            {
                if (!IsStillThere(page, visit)) return;
                left = page.LastActive + PeopleEndpoints.ClaimLife - DateTime.UtcNow;
                if (left > TimeSpan.Zero) continue;
                Leave(page);
                Send();
            }
        }
    }

    private bool IsStillThere(Page page, long visit) =>
        page.Visit == visit && _pages.TryGetValue(page.Person.PageId, out var current) && current == page;

    /// <summary>Other people on the same piece. The devices of the same person do not get in each other's way.</summary>
    private IEnumerable<Page> Others(OnlinePerson person) => _pages.Values.Where(p =>
        p.Person.PersonId != person.PersonId && p.Person.SetId == person.SetId && p.Person.Piece == person.Piece);

    private void Leave(Page page)
    {
        page.Person = page.Person with { Piece = null, Holds = false };
        page.Visit = ++_visits;
    }

    /// <summary>Inside the lock, so that the last list sent is the right one.</summary>
    private void Send() => _ = hub.Clients.All.SendAsync("PeopleOnline",
        _pages.Values.Select(p => p.Person).OrderBy(p => p.PersonId).ThenBy(p => p.PageId, StringComparer.Ordinal).ToList());
}

public sealed class SortingHub(Presence presence) : Hub
{
    /// <summary>Who is using this device and which piece they are on.</summary>
    public void Here(string pageId, int personId, int? setId, PieceRef? piece) =>
        presence.Set(Context.ConnectionId, new(pageId, personId, setId, piece, false));

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        presence.Remove(Context.ConnectionId);
        return Task.CompletedTask;
    }
}
