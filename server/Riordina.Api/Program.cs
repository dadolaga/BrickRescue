using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Riordina.Api;
using Riordina.Api.Catalog;
using Riordina.Api.Counting;
using Riordina.Api.Data;
using Riordina.Api.Live;
using Riordina.Api.Missing;
using Riordina.Api.People;
using Riordina.Api.Photos;
using Riordina.Api.Sets;
using Riordina.Api.Sorting;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(o => o.UseNpgsql(builder.Configuration.GetConnectionString("Db")));
builder.Services.AddSingleton<CatalogImporter>();
builder.Services.AddHttpClient<RebrickableFiles>(http =>
{
    http.BaseAddress = new Uri("https://cdn.rebrickable.com/media/downloads/");
    http.Timeout = TimeSpan.FromMinutes(5);
    http.DefaultRequestHeaders.UserAgent.ParseAdd("riordina/1.0");
});
builder.Services.AddHttpClient<IPieceRecognizer, Brickognize>(http =>
{
    http.BaseAddress = new Uri(builder.Configuration["Brickognize:Url"] ?? "https://api.brickognize.com/");
    http.Timeout = TimeSpan.FromSeconds(10);
    http.DefaultRequestHeaders.UserAgent.ParseAdd("riordina/1.0");
});
var enumsAsText = new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseLower, allowIntegerValues: false);
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(enumsAsText));
builder.Services.AddSignalR().AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(enumsAsText));
builder.Services.AddSingleton<Presence>();
builder.Services.AddSingleton<LiveUpdates>();
builder.Services.AddResponseCompression();

var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();

app.UseResponseCompression();
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    // Vite puts a hash in the names of the files in "assets", so those never change. The page must always be fresh.
    OnPrepareResponse = c => c.Context.Response.Headers.CacheControl =
        c.Context.Request.Path.StartsWithSegments("/assets") ? "public, max-age=31536000, immutable" : "no-cache",
});

var api = app.MapGroup("/api");
api.MapCatalog();
api.MapSets();
api.MapCounting();
api.MapSorting();
api.MapTray();
api.MapPeople();
api.MapPhotos();
api.MapMissing();
api.MapFallback(() => Errors.NotFound("not_found"));
app.MapHub<SortingHub>("/hubs/sorting");

app.MapFallbackToFile("index.html", new StaticFileOptions
{
    OnPrepareResponse = c => c.Context.Response.Headers.CacheControl = "no-cache",
});

app.Run();
