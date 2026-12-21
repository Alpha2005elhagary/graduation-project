import 'dart:async';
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
  static Completer<void>? _playing;

  static void _finish() {
    final Completer<void>? c = _playing;
    _playing = null;
    if (c != null && !c.isCompleted) c.complete();
  }

  /// Plays [audioBase64] and completes when playback ends or is stopped.
  /// Never throws.
  static Future<void> playAndWait(
    String audioBase64, {
    String mimeType = 'audio/mpeg',
    Duration maxWait = const Duration(minutes: 2),
  }) async {
    Uint8List bytes;
    try {
      bytes = base64Decode(audioBase64);
    } catch (_) {
      return;
    }
    await playBytes(bytes, mimeType: mimeType, maxWait: maxWait);
  }

  /// Plays raw audio bytes (for example a WAV buffer) and completes when
  /// playback ends or is stopped. Never throws.
  static Future<void> playBytes(
    Uint8List bytes, {
    String mimeType = 'audio/wav',
    Duration maxWait = const Duration(minutes: 2),
  }) async {
    if (bytes.isEmpty) return;
    await stop();
    try {
      if (!_configured) {
        await _player.setReleaseMode(ReleaseMode.stop);
        _player.onPlayerComplete.listen((_) => _finish());
        _configured = true;
      }
      final Completer<void> done = Completer<void>();
      _playing = done;
      await _player.play(BytesSource(bytes, mimeType: mimeType));
      await done.future.timeout(maxWait, onTimeout: () {});
    } catch (_) {
      // Playback not available on this device; keep the chat silent.
    } finally {
      _finish();
    }
  }

  static Future<void> stop() async {
    _finish();
    try {
      await _player.stop();
    } catch (_) {
      // Nothing to stop.
    }
  }
}
