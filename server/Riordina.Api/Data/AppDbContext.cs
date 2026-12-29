using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Riordina.Domain;

namespace Riordina.Api.Data;

public sealed partial class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<CatalogSet> CatalogSets => Set<CatalogSet>();
    public DbSet<Part> Parts => Set<Part>();
    public DbSet<Color> Colors => Set<Color>();
    public DbSet<SetPart> SetParts => Set<SetPart>();
    public DbSet<PartAlias> PartAliases => Set<PartAlias>();
    public DbSet<ColorAlias> ColorAliases => Set<ColorAlias>();
    public DbSet<CatalogImport> CatalogImports => Set<CatalogImport>();
    public DbSet<OwnedSet> OwnedSets => Set<OwnedSet>();

    /// <summary>One change at a time, until the end of the transaction. With few people this is enough.</summary>
    public Task LockChangesAsync(CancellationToken cancel) =>
        Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(1)", cancel);

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<CatalogSet>().HasKey(s => s.SetNum);
        model.Entity<Part>().HasKey(p => p.PartNum);
        model.Entity<Color>().Property(c => c.Id).ValueGeneratedNever();

        model.Entity<SetPart>(e =>
        {
            e.HasKey(p => new { p.SetNum, p.PartNum, p.ColorId, p.Kind });
            e.Property(p => p.Kind).HasConversion(k => k.ToString().ToLowerInvariant(), s => Enum.Parse<PieceKind>(s, true));
            e.HasOne(p => p.Set).WithMany().HasForeignKey(p => p.SetNum).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(p => p.Part).WithMany().HasForeignKey(p => p.PartNum).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(p => p.Color).WithMany().HasForeignKey(p => p.ColorId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("ck_set_part_kind", "kind IN ('normal', 'spare', 'minifig', 'sticker')");
                t.HasCheckConstraint("ck_set_part_quantity", "quantity > 0");
            });
        });

        model.Entity<PartAlias>().HasKey(a => new { a.BricklinkId, a.PartNum });
        model.Entity<PartAlias>().HasIndex(a => a.PartNum);
        model.Entity<PartAlias>().HasOne<Part>().WithMany().HasForeignKey(a => a.PartNum).OnDelete(DeleteBehavior.Restrict);
        model.Entity<ColorAlias>().HasKey(a => a.ColorId);
        model.Entity<ColorAlias>().Property(a => a.ColorId).ValueGeneratedNever();
        model.Entity<ColorAlias>().HasOne<Color>().WithOne().HasForeignKey<ColorAlias>(a => a.ColorId).OnDelete(DeleteBehavior.Restrict);

        model.Entity<OwnedSet>(e =>
        {
            e.Property(s => s.Status).HasConversion(s => s == SetStatus.Built ? "built" : "to_sort", s => s == "built" ? SetStatus.Built : SetStatus.ToSort);
            e.HasOne(s => s.Set).WithMany().HasForeignKey(s => s.SetNum).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(s => s.BinNumber).IsUnique().HasFilter("removed_at IS NULL AND status = 'to_sort'");
            e.ToTable(t => t.HasCheckConstraint("ck_owned_set_bin",
                "(status = 'to_sort' AND bin_number > 0) OR (status = 'built' AND bin_number IS NULL)"));
        });

        // PostgreSQL names: SetPart.PartNum becomes set_part.part_num.
        foreach (var entity in model.Model.GetEntityTypes())
        {
            entity.SetTableName(SnakeCase(entity.ClrType.Name));
            foreach (var property in entity.GetProperties()) property.SetColumnName(SnakeCase(property.Name));
        }
    }

    private static string SnakeCase(string name) => WordStart().Replace(name, "_$1").ToLowerInvariant();

    [GeneratedRegex("(?<!^)([A-Z])")]
    private static partial Regex WordStart();
}
