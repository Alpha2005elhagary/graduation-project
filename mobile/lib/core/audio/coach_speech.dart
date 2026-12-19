import 'dart:convert';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';

/// Plays coach replies returned by `/api/coach/tts` as base64 audio.
///
/// Sound is an extra: any playback failure is ignored so the chat never breaks.
class CoachSpeech {
  CoachSpeech._();

  static final AudioPlayer _player = AudioPlayer();
  static bool _configured = false;

  static Future<void> speakBase64(
    String audioBase64, {
    String mimeType = 'audio/mpeg',
  }) async {
    final Uint8List bytes = base64Decode(audioBase64);
    if (bytes.isEmpty) return;
    await stop();
    try {
      if (!_configured) {
        await _player.setReleaseMode(ReleaseMode.stop);
        _configured = true;
      }
      await _player.play(BytesSource(bytes, mimeType: mimeType));
    } catch (_) {
      // Playback not available on this device; keep the chat silent.
    }
  }

  static Future<void> stop() async {
    try {
      await _player.stop();
    } catch (_) {
      // Nothing to stop.
    }
  }
}
