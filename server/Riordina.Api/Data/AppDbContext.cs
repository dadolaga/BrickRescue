using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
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
    public DbSet<Operation> Operations => Set<Operation>();
    public DbSet<Movement> Movements => Set<Movement>();
    public DbSet<Person> People => Set<Person>();
    public DbSet<SearchClaim> SearchClaims => Set<SearchClaim>();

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
            e.Property(p => p.Kind).HasConversion(LowerCase<PieceKind>());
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

        model.Entity<Operation>(e =>
        {
            e.Property(o => o.Id).ValueGeneratedNever();
            e.Property(o => o.Type).HasConversion(LowerCase<OperationType>());
            e.HasIndex(o => o.UndoesOperationId).IsUnique();
            e.HasOne<Person>().WithMany().HasForeignKey(o => o.PersonId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Operation>().WithOne().HasForeignKey<Operation>(o => o.UndoesOperationId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<Movement>(e =>
        {
            e.Property(m => m.Place).HasConversion(LowerCase<Place>());
            e.Property(m => m.Kind).HasConversion(LowerCase<PieceKind>());
            e.HasOne<Operation>().WithMany(o => o.Movements).HasForeignKey(m => m.OperationId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(m => m.OwnedSet).WithMany().HasForeignKey(m => m.OwnedSetId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Part>().WithMany().HasForeignKey(m => m.PartNum).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Color>().WithMany().HasForeignKey(m => m.ColorId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(m => new { m.OwnedSetId, m.PartNum, m.ColorId, m.Kind });
            e.ToTable(t =>
            {
                t.HasCheckConstraint("ck_movement_place", "place IN ('tray', 'bin', 'extra') AND (place = 'bin') = (owned_set_id IS NOT NULL)");
                t.HasCheckConstraint("ck_movement_kind", "kind IN ('normal', 'spare', 'minifig')");
                t.HasCheckConstraint("ck_movement_quantity", "quantity <> 0");
            });
        });

        // The endpoint that adds people looks for the name ignoring case, inside the lock.
        model.Entity<Person>().HasIndex(p => p.Name).IsUnique();
        model.Entity<SearchClaim>(e =>
        {
            e.HasIndex(c => new { c.PersonId, c.PartNum, c.ColorId, c.OwnedSetId }).IsUnique().AreNullsDistinct(false);
            e.HasOne<Person>().WithMany().HasForeignKey(c => c.PersonId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Part>().WithMany().HasForeignKey(c => c.PartNum).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Color>().WithMany().HasForeignKey(c => c.ColorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(c => c.OwnedSet).WithMany().HasForeignKey(c => c.OwnedSetId).OnDelete(DeleteBehavior.Cascade);
        });

        // PostgreSQL names: SetPart.PartNum becomes set_part.part_num.
        foreach (var entity in model.Model.GetEntityTypes())
        {
            entity.SetTableName(SnakeCase(entity.ClrType.Name));
            foreach (var property in entity.GetProperties()) property.SetColumnName(SnakeCase(property.Name));
        }
    }

    private static ValueConverter<T, string> LowerCase<T>() where T : struct, Enum =>
        new(v => v.ToString().ToLowerInvariant(), s => Enum.Parse<T>(s, true));

    private static string SnakeCase(string name) => WordStart().Replace(name, "_$1").ToLowerInvariant();

    [GeneratedRegex("(?<!^)([A-Z])")]
    private static partial Regex WordStart();
}
