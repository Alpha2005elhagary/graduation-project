import 'package:audioplayers/audioplayers.dart';

/// Plays the short welcome chime when the app opens.
///
/// Sound is an extra, never a requirement: if the device cannot play it the
/// mistake is ignored so the splash animation always runs.
class WelcomeSound {
  WelcomeSound._();

  static final AudioPlayer _player = AudioPlayer();
  static bool _started = false;

  static Future<void> play() async {
    if (_started) return;
    _started = true;
    try {
      await _player.setReleaseMode(ReleaseMode.stop);
      await _player.setVolume(0.55);
      await _player.play(AssetSource('audio/welcome.wav'));
    } catch (_) {
      // No audio on this device; keep going silently.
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
