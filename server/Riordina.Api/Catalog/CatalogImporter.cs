using Microsoft.EntityFrameworkCore;
using Npgsql;
using Riordina.Api.Data;

namespace Riordina.Api.Catalog;

public enum ImportStep { Downloading, Reading, Saving }

/// <param name="Error">Why the last import failed: "download", "format" or "save".</param>
public sealed record ImportState(bool Running, ImportStep? Step, int Percent, string? Error);

/// <summary>Runs the import in the background, one at a time, and remembers how far it is.</summary>
public sealed class CatalogImporter(IServiceScopeFactory scopes, IHostApplicationLifetime lifetime, ILogger<CatalogImporter> log)
{
    private readonly Lock _lock = new();
    private ImportState _state = new(false, null, 0, null);

    public ImportState State { get { lock (_lock) return _state; } }

    /// <returns>False if an import is already running.</returns>
    public bool TryStart()
    {
        lock (_lock)
        {
            if (_state.Running) return false;
            _state = new(true, ImportStep.Downloading, 0, null);
        }
        _ = Task.Run(() => RunAsync(lifetime.ApplicationStopping));
        return true;
    }

    private async Task RunAsync(CancellationToken cancel)
    {
        var folder = Directory.CreateTempSubdirectory("catalog-").FullName;
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var files = scope.ServiceProvider.GetRequiredService<RebrickableFiles>();
            for (var i = 0; i < RebrickableFiles.Names.Length; i++)
            {
                Set(ImportStep.Downloading, 20 * i / RebrickableFiles.Names.Length);
                await files.DownloadAsync(RebrickableFiles.Names[i], folder, cancel);
            }

            Set(ImportStep.Reading, 20);
            var data = CatalogReader.Read(folder);

            Set(ImportStep.Saving, 40);
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>().Database;
            await db.OpenConnectionAsync(cancel);
            await CatalogWriter.SaveAsync((NpgsqlConnection)db.GetDbConnection(), data, p => Set(ImportStep.Saving, 40 + (int)(60 * p)), cancel);

            log.LogInformation("Catalog imported: {Sets} sets, {Parts} parts", data.Sets.Count, data.Parts.Count);
            Finish(null);
        }
        catch (Exception e)
        {
            log.LogError(e, "Catalog import failed");
            Finish(e is HttpRequestException or TaskCanceledException ? "download"
                : e is InvalidDataException or FormatException or CsvHelper.CsvHelperException or KeyNotFoundException ? "format" : "save");
        }
        finally
        {
            Directory.Delete(folder, recursive: true);
            // The import needs a lot of memory for a few seconds: give it back to the server.
            GC.Collect(GC.MaxGeneration, GCCollectionMode.Aggressive, true, true);
        }
    }

    private void Set(ImportStep step, int percent) { lock (_lock) _state = new(true, step, percent, null); }
    private void Finish(string? error) { lock (_lock) _state = new(false, null, 0, error); }
}
