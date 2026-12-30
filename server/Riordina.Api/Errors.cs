namespace Riordina.Api;

/// <summary>Errors carry a code. The Italian message is written by the web app.</summary>
public static class Errors
{
    public static IResult Invalid(string code) => Create(400, code);
    public static IResult NotFound(string code) => Create(404, code);
    public static IResult Conflict(string code) => Create(409, code);
    public static IResult Unavailable(string code) => Create(503, code);

    private static IResult Create(int status, string code) => Results.Json(new { code }, statusCode: status);
}
