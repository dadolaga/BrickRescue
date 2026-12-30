using Riordina.Domain;

namespace Riordina.Api.Data;

// --- Catalog, imported from Rebrickable ---

public sealed class CatalogSet
{
    public required string SetNum { get; set; }
    public required string Name { get; set; }
    public int Year { get; set; }
    public int NumParts { get; set; }
    public int NumMinifigs { get; set; }
    public string? ImageUrl { get; set; }
}

public sealed class Part
{
    public required string PartNum { get; set; }
    public required string Name { get; set; }
    public required string Category { get; set; }
}

public sealed class Color
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string Rgb { get; set; }
    public bool IsTrans { get; set; }
}

public sealed class SetPart
{
    public required string SetNum { get; set; }
    public required string PartNum { get; set; }
    public int ColorId { get; set; }
    public PieceKind Kind { get; set; }
    public int Quantity { get; set; }
    public string? ImageUrl { get; set; }

    public CatalogSet? Set { get; set; }
    public Part? Part { get; set; }
    public Color? Color { get; set; }
}

public sealed class PartAlias
{
    public required string BricklinkId { get; set; }
    public required string PartNum { get; set; }
    /// <summary>The BrickLink code to use when exporting this part.</summary>
    public bool IsExport { get; set; }
}

public sealed class ColorAlias
{
    public int ColorId { get; set; }
    public int BricklinkColorId { get; set; }
}

/// <summary>A completed import. Failed ones leave no trace: the previous catalog stays valid.</summary>
public sealed class CatalogImport
{
    public int Id { get; set; }
    public DateTime FinishedAt { get; set; }
    public int Sets { get; set; }
    public int Parts { get; set; }
}

// --- App data ---

public enum SetStatus { ToSort, Built }

public sealed class OwnedSet
{
    public int Id { get; set; }
    public required string SetNum { get; set; }
    public SetStatus Status { get; set; }
    /// <summary>Order number, never shown. Empty when the set is built.</summary>
    public int? BinNumber { get; set; }
    public bool HasInstructions { get; set; }
    public bool HasStickers { get; set; }
    public bool HasBox { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? RemovedAt { get; set; }

    public CatalogSet? Set { get; set; }
}

/// <summary>A name chosen on entry, to know who did what. There are no passwords.</summary>
public sealed class Person
{
    public int Id { get; set; }
    public required string Name { get; set; }
}

/// <summary>
/// <see cref="Count"/>: checking a set. <see cref="Place"/>: from the hand to the containers. <see cref="Find"/>: into the tray.
/// <see cref="Store"/>: from the tray to the containers. <see cref="Correct"/>: the tray had another quantity.
/// <see cref="Transfer"/>: from a container, or "In più", to a set. <see cref="Dismantle"/>: a built set taken apart.
/// </summary>
public enum OperationType { Count, Undo, Place, Find, Store, Correct, Transfer, Dismantle }

/// <summary>Something a person did. It is never changed or deleted: to undo it, another one is added.</summary>
public sealed class Operation
{
    /// <summary>The <c>requestId</c> sent by the client, so the same request is never saved twice.</summary>
    public Guid Id { get; set; }
    public OperationType Type { get; set; }
    /// <summary>Empty for what was done before people had names.</summary>
    public int? PersonId { get; set; }
    public DateTime CreatedAt { get; set; }
    public Guid? UndoesOperationId { get; set; }

    public List<Movement> Movements { get; set; } = [];
}

public enum Place { Tray, Bin, Extra }

/// <summary>Pieces entering a place, or leaving it when <see cref="Quantity"/> is negative.</summary>
public sealed class Movement
{
    public long Id { get; set; }
    public Guid OperationId { get; set; }
    public Place Place { get; set; }
    /// <summary>Only for <see cref="Place.Bin"/>.</summary>
    public int? OwnedSetId { get; set; }
    public required string PartNum { get; set; }
    public int ColorId { get; set; }
    public PieceKind Kind { get; set; }
    public int Quantity { get; set; }

    public OwnedSet? OwnedSet { get; set; }
}

/// <summary>"Lo cerco io": the piece stays with this person also while they are on other pieces.</summary>
public sealed class SearchClaim
{
    public int Id { get; set; }
    public int PersonId { get; set; }
    public required string PartNum { get; set; }
    public int ColorId { get; set; }
    /// <summary>Empty when the piece is looked for in all the sets.</summary>
    public int? OwnedSetId { get; set; }
    public DateTime ExpiresAt { get; set; }

    public OwnedSet? OwnedSet { get; set; }
}
