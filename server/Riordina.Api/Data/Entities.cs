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
    /// <summary>Empty when the set is built.</summary>
    public int? BinNumber { get; set; }
    public bool HasInstructions { get; set; }
    public bool HasStickers { get; set; }
    public bool HasBox { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? RemovedAt { get; set; }

    public CatalogSet? Set { get; set; }
}
