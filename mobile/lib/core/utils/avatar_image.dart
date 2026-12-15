import 'dart:convert';
import 'dart:typed_data';

import 'package:image/image.dart' as img;

/// The profile photo is kept inside the account state, so the picked file is
/// turned into a small JPEG data URL (same size and quality as the web app).
const int avatarMaxSide = 240;
const int avatarJpegQuality = 85;

/// Returns a `data:image/jpeg;base64,...` string, or null when the bytes are
/// not a readable image.
String? avatarDataUrlFromBytes(Uint8List bytes) {
  final img.Image? decoded = img.decodeImage(bytes);
  if (decoded == null) return null;

  final bool landscape = decoded.width >= decoded.height;
  final img.Image resized = (decoded.width > avatarMaxSide || decoded.height > avatarMaxSide)
      ? img.copyResize(
          decoded,
          width: landscape ? avatarMaxSide : null,
          height: landscape ? null : avatarMaxSide,
          interpolation: img.Interpolation.linear,
        )
      : decoded;

  final Uint8List jpeg = img.encodeJpg(resized, quality: avatarJpegQuality);
  return 'data:image/jpeg;base64,${base64Encode(jpeg)}';
}

/// Reads the bytes back from a stored data URL so the image can be shown.
Uint8List? avatarBytesFromDataUrl(String? dataUrl) {
  if (dataUrl == null || dataUrl.trim().isEmpty) return null;
  final int comma = dataUrl.indexOf(',');
  final String encoded = comma >= 0 ? dataUrl.substring(comma + 1) : dataUrl;
  try {
    return base64Decode(encoded);
  } catch (_) {
    return null;
  }
}
