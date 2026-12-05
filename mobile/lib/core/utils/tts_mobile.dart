import 'package:flutter/services.dart';

const _channel = MethodChannel('ma3ak/tts');

class TtsService {
  static Future<void> speak(String text, bool isAr) async {
    try {
      await _channel.invokeMethod('speak', {'text': text, 'lang': isAr ? 'ar' : 'en'});
    } catch (_) {}
  }

  static Future<void> stop() async {
    try {
      await _channel.invokeMethod('stop');
    } catch (_) {}
  }
}