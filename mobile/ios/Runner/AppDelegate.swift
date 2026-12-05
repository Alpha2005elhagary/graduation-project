import Flutter
import UIKit
import AVFoundation

class TtsHandler: NSObject, FlutterMethodCallHandler {
    private let synthesizer = AVSpeechSynthesizer()

    func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
        switch call.method {
        case "speak":
            let args = call.arguments as? [String: Any]
            let text = args?["text"] as? String ?? ""
            let lang = args?["lang"] as? String ?? "en"
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = AVSpeechSynthesisVoice(language: lang == "ar" ? "ar-SA" : "en-US")
            synthesizer.speak(utterance)
            result(nil)
        case "stop":
            synthesizer.stopSpeaking(at: .immediate)
            result(nil)
        default:
            result(FlutterMethodNotImplemented)
        }
    }
}

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
    private let ttsHandler = TtsHandler()

    override func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        return super.application(application, didFinishLaunchingWithOptions: launchOptions)
    }

    func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
        GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
        if let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "Ma3akTts") {
            let channel = FlutterMethodChannel(name: "ma3ak/tts", binaryMessenger: registrar.messenger())
            channel.setMethodCallHandler(ttsHandler.handle)
        }
    }
}