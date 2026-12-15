import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:superwallkit_flutter/superwallkit_flutter.dart';

bool _superwallReady = false;

/// True after Superwall finished configuring for the current platform.
bool get isSuperwallReady => _superwallReady;

/// Configures Superwall with the public API key of the current platform.
///
/// Without a key the SDK stays off and the app behaves as before.
void configureSuperwall() {
  if (kIsWeb) return;

  const String iosKey = String.fromEnvironment('SUPERWALL_IOS_API_KEY');
  const String androidKey = String.fromEnvironment('SUPERWALL_ANDROID_API_KEY');

  final String apiKey;
  switch (defaultTargetPlatform) {
    case TargetPlatform.iOS:
      apiKey = iosKey;
    case TargetPlatform.android:
      apiKey = androidKey;
    default:
      return;
  }
  if (apiKey.isEmpty) return;

  Superwall.configure(
    apiKey,
    completion: () {
      _superwallReady = true;
    },
  );
}

/// Records the completed sign-up as one custom Superwall event.
///
/// Runs only after the sign-up succeeded and Superwall is ready. Failures are
/// swallowed so the flow is never blocked.
void recordSignupCompleted() {
  if (!isSuperwallReady) return;
  try {
    unawaited(Superwall.shared.registerPlacement('app_metric_signup_completed').catchError((Object error) {
      debugPrint('Superwall event skipped: $error');
    }));
  } catch (error) {
    debugPrint('Superwall event skipped: $error');
  }
}
