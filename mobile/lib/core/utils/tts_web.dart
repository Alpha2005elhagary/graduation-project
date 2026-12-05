import 'dart:js_interop';

@JS('window.speechSynthesis')
external _SpeechSynthesis? get _speechSynthesis;

@JS()
@staticInterop
class _SpeechSynthesis {}

extension _SpeechSynthesisExt on _SpeechSynthesis {
  external void speak(_SpeechSynthesisUtterance utterance);
  external void cancel();
}

@JS()
@anonymous
@staticInterop
class _SpeechSynthesisUtterance {
  external factory _SpeechSynthesisUtterance();
}

extension _SpeechSynthesisUtteranceExt on _SpeechSynthesisUtterance {
  external set text(String value);
  external set lang(String value);
  external set rate(double value);
}

class TtsService {
  static void speak(String text, bool isAr) {
    final synth = _speechSynthesis;
    if (synth == null) return;
    synth.cancel();
    final utter = _SpeechSynthesisUtterance();
    utter.text = text;
    utter.lang = isAr ? 'ar-SA' : 'en-US';
    utter.rate = 1.0;
    synth.speak(utter);
  }

  static void stop() {
    _speechSynthesis?.cancel();
  }
}