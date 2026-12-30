using System.Net.Http.Headers;
using System.Text.Json;

namespace Riordina.Api.Photos;

/// <summary>https://api.brickognize.com/docs. What we know about it is in docs/external-services.md.</summary>
public sealed class Brickognize(HttpClient http) : IPieceRecognizer
{
    /// <summary>By default the proposals below 0.5 are dropped, but the right piece may be among them when the photo is not good.</summary>
    private const string Predict = "predict/parts/?top_k_items=10&min_similarity_items=0.25";

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    private sealed record Answer(List<Item>? Items);
    private sealed record Item(string? Id, string? Name, string? ImgUrl, string? Type, double Score);

    public Task<IReadOnlyList<RecognizedPiece>> RecognizeAsync(byte[] jpeg, CancellationToken cancel) => CallAsync<IReadOnlyList<RecognizedPiece>>(async () =>
    {
        using var file = new ByteArrayContent(jpeg);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        using var form = new MultipartFormDataContent { { file, "query_image", "piece.jpg" } };
        using var response = await http.PostAsync(Predict, form, cancel);
        response.EnsureSuccessStatusCode();
        var answer = await response.Content.ReadFromJsonAsync<Answer>(Json, cancel);
        return (answer?.Items ?? throw new JsonException("No items"))
            .Where(i => !string.IsNullOrEmpty(i.Id) && i.Type is null or "part")
            .OrderByDescending(i => i.Score)
            .Select(i => new RecognizedPiece(i.Id!, i.Name ?? i.Id!, i.ImgUrl, i.Score))
            .ToList();
    }, cancel);

    public async Task<bool> IsAvailableAsync(CancellationToken cancel)
    {
        try
        {
            return await CallAsync(async () =>
            {
                using var response = await http.GetAsync("health/", cancel);
                return response.IsSuccessStatusCode;
            }, cancel);
        }
        catch (RecognitionUnavailableException)
        {
            return false;
        }
    }

    private static async Task<T> CallAsync<T>(Func<Task<T>> call, CancellationToken cancel)
    {
        try
        {
            return await call();
        }
        // A cancellation that nobody asked for is the timeout.
        catch (Exception e) when (e is HttpRequestException or JsonException or OperationCanceledException && !cancel.IsCancellationRequested)
        {
            throw new RecognitionUnavailableException("Brickognize does not answer as expected", e);
        }
    }
}
