namespace Riordina.Api.Photos;

/// <summary>
/// The browser already draws the photo again, without hidden data. This makes sure of it before the photo leaves the house:
/// who receives it may publish it.
/// </summary>
public static class JpegCleaner
{
    /// <summary>Copies only the picture: no place, date, phone model, comments, or video after the image. Empty when it is not a JPEG.</summary>
    public static byte[]? Clean(ReadOnlySpan<byte> data)
    {
        if (data.Length < 4 || data[0] != 0xFF || data[1] != 0xD8) return null;
        using var result = new MemoryStream(data.Length);
        result.Write(data[..2]);
        var i = 2;
        while (i + 1 < data.Length && data[i] == 0xFF)
        {
            var marker = data[i + 1];
            if (marker == 0xFF) { i++; continue; }
            if (marker == 0xD9) { result.Write([0xFF, 0xD9]); return result.ToArray(); }
            if (i + 3 >= data.Length) return null;
            var length = data[i + 2] << 8 | data[i + 3];
            var end = i + 2 + length;
            if (length < 2 || end > data.Length) return null;
            var content = data[(i + 4)..end];
            var hidden = marker is >= 0xE0 and <= 0xEF or 0xFE;
            var needed = marker is 0xE0 && content.StartsWith("JFIF\0"u8) || marker is 0xEE && content.StartsWith("Adobe"u8)
                || marker is 0xE2 && content.StartsWith("ICC_PROFILE\0"u8);
            if (!hidden || needed) result.Write(data[i..end]);
            i = end;
            if (marker != 0xDA) continue;

            // Compressed data: goes on until a marker that is neither an escaped 0xFF nor a restart marker.
            var start = i;
            while (i + 1 < data.Length && !(data[i] == 0xFF && data[i + 1] is not (0x00 or 0xFF or >= 0xD0 and <= 0xD7))) i++;
            result.Write(data[start..i]);
        }
        return null;
    }
}
