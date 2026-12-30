using System.Net;
using System.Text;
using Riordina.Api.Photos;
using Riordina.Domain;

namespace Riordina.Tests;

public class PhotoTests
{
    [Theory]
    [InlineData("3069", "3069")]
    [InlineData("3069b", "3069")]
    [InlineData("3069bpr0055", "3069bpr0055")]
    [InlineData("75c12", "75c12")]
    public void Only_plain_codes_have_variants(string partNum, string family) => Assert.Equal(family, MoldVariants.Family(partNum));

    private static RecognitionResponse Build(string recognized, string aliases, string catalog, string inSets) => Proposals.Build(
        [.. recognized.Split(' ').Select((code, i) => new RecognizedPiece(code, code, null, 1 - i * 0.1))],
        aliases.Split(' ').Select(a => a.Split('=')).ToLookup(a => a[0], a => a[1]),
        catalog.Split(' ').ToDictionary(p => p, p => ("Name of " + p, (string?)null)),
        inSets.Split(' ').ToHashSet());

    private static string Text(RecognitionResponse r) => string.Join(" ", r.Proposals.Select(p => string.Join("+", p.Variants.Select(v => v.PartNum))));

    [Fact]
    public void A_code_is_translated_and_the_pieces_of_the_sets_come_first() =>
        Assert.Equal("6141 3001 3003", Text(Build("3001 3003 4073", "3001=3001 3003=3003 4073=6141", "3001 3003 6141", "6141")));

    [Fact]
    public void Variants_are_side_by_side_with_the_one_of_the_sets_first() =>
        Assert.Equal("3069b+3069a", Text(Build("3069a", "3069a=3069a", "3069a 3069b", "3069b")));

    [Fact]
    public void Variants_that_no_set_needs_are_not_added() =>
        Assert.Equal("3069a", Text(Build("3069a", "3069a=3069a", "3069a 3069b", "3001")));

    [Fact]
    public void A_code_with_several_parts_shows_them_all_once() =>
        Assert.Equal("3010+3010a", Text(Build("3010 3010a", "3010=3010 3010=3010a 3010a=3010a", "3010 3010a", "3001")));

    [Fact]
    public void A_code_without_a_part_is_unknown_even_if_the_same_code_exists()
    {
        var response = Build("3024 3001", "3001=3001", "3001 3024", "3001");
        Assert.Equal("3001", Text(response));
        Assert.Equal("3024", Assert.Single(response.Unknown).Code);
    }

    [Fact]
    public void Hidden_data_is_removed_from_the_photo()
    {
        byte[] exif = [0xFF, 0xE1, 0, 12, .. "Exif\0\0GPS!"u8], comment = [0xFF, 0xFE, 0, 6, .. "Home"u8], table = [0xFF, 0xDB, 0, 4, 1, 2],
            scan = [0xFF, 0xDA, 0, 3, 7, 10, 0xFF, 0x00, 11, 0xFF, 0xD0, 12], end = [0xFF, 0xD9];
        byte[] start = [0xFF, 0xD8];
        var cleaned = JpegCleaner.Clean([.. start, .. exif, .. comment, .. table, .. scan, .. end, .. "video"u8]);
        Assert.Equal([.. start, .. table, .. scan, .. end], cleaned!);
    }

    [Theory]
    [InlineData("not a photo")]
    [InlineData("")]
    public void What_is_not_a_photo_is_refused(string text) => Assert.Null(JpegCleaner.Clean(Encoding.UTF8.GetBytes(text)));

    /// <summary>Answers in place of the real service, which is never called by the tests.</summary>
    private sealed class FakeService(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel) => answer(request, cancel);
    }

    private static Brickognize Service(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer, int timeout = 10_000) =>
        new(new HttpClient(new FakeService(answer)) { BaseAddress = new Uri("http://fake/"), Timeout = TimeSpan.FromMilliseconds(timeout) });

    private static Task<HttpResponseMessage> Answer(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });

    [Fact]
    public async Task The_answer_of_the_service_is_read()
    {
        string? sent = null;
        var service = Service(async (request, cancel) =>
        {
            sent = $"{request.Method} {request.RequestUri!.AbsolutePath} {await request.Content!.ReadAsStringAsync(cancel)}";
            return await Answer("""{"listing_id":"x","bounding_box":{},"items":[{"id":"3001","name":"Brick 2 x 4","img_url":"http://i/1.webp","external_sites":[],"category":"Brick","type":"part","score":0.4},{"id":"3003","name":"Brick 2 x 2","img_url":"http://i/2.webp","external_sites":[],"category":null,"type":"part","score":0.8}]}""");
        });
        var pieces = await service.RecognizeAsync([1, 2], default);
        Assert.Equal([new("3003", "Brick 2 x 2", "http://i/2.webp", 0.8), new("3001", "Brick 2 x 4", "http://i/1.webp", 0.4)], pieces);
        Assert.StartsWith("POST /predict/parts/", sent);
        Assert.Contains("name=query_image", sent);
    }

    [Theory]
    [InlineData("{}", HttpStatusCode.OK)]
    [InlineData("<html>", HttpStatusCode.OK)]
    [InlineData("{}", HttpStatusCode.Gone)]
    public async Task An_unexpected_answer_means_not_available(string body, HttpStatusCode status) =>
        await Assert.ThrowsAsync<RecognitionUnavailableException>(() => Service((_, _) => Answer(body, status)).RecognizeAsync([1], default));

    [Fact]
    public async Task No_answer_in_time_means_not_available()
    {
        var service = Service(async (_, cancel) => { await Task.Delay(Timeout.Infinite, cancel); return new(); }, 50);
        await Assert.ThrowsAsync<RecognitionUnavailableException>(() => service.RecognizeAsync([1], default));
        Assert.False(await service.IsAvailableAsync(default));
    }
}
