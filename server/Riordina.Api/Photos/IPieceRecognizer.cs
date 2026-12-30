namespace Riordina.Api.Photos;

/// <param name="Code">BrickLink code: it has to be translated, even when it looks like one of Rebrickable.</param>
/// <param name="Score">From 0 to 1.</param>
public sealed record RecognizedPiece(string Code, string Name, string? ImageUrl, double Score);

/// <summary>Tells the shape of a piece from a photo. The rest of the app does not know which service does it, and works without it.</summary>
public interface IPieceRecognizer
{
    /// <summary>The best proposal first. Nothing when the photo is not clear.</summary>
    /// <exception cref="RecognitionUnavailableException">The service does not answer, or not as expected.</exception>
    Task<IReadOnlyList<RecognizedPiece>> RecognizeAsync(byte[] jpeg, CancellationToken cancel);

    Task<bool> IsAvailableAsync(CancellationToken cancel);
}

public sealed class RecognitionUnavailableException(string message, Exception? inner = null) : Exception(message, inner);
