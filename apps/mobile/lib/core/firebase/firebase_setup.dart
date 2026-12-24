import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Firebase project settings, from `--dart-define` (config/staging.json,
/// config/prod.json). They identify the app to Firebase and are not secrets;
/// keeping them out of `google-services.json` / `GoogleService-Info.plist`
/// means a build without them still compiles and simply reports nothing.
abstract final class FirebaseConfig {
  static const String apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const String projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const String senderId = String.fromEnvironment(
    'FIREBASE_MESSAGING_SENDER_ID',
  );
  static const String androidAppId = String.fromEnvironment(
    'FIREBASE_ANDROID_APP_ID',
  );
  static const String iosAppId = String.fromEnvironment('FIREBASE_IOS_APP_ID');
  static const String iosBundleId = String.fromEnvironment(
    'FIREBASE_IOS_BUNDLE_ID',
    defaultValue: 'space.backofhouse.app',
  );

  /// Null when this build has no Firebase project for the platform.
  static FirebaseOptions? forPlatform(TargetPlatform platform) {
    if (kIsWeb || apiKey.isEmpty || projectId.isEmpty || senderId.isEmpty) {
      return null;
    }
    final appId = switch (platform) {
      TargetPlatform.android => androidAppId,
      TargetPlatform.iOS => iosAppId,
      _ => '',
    };
    if (appId.isEmpty) return null;
    return FirebaseOptions(
      apiKey: apiKey,
      appId: appId,
      messagingSenderId: senderId,
      projectId: projectId,
      iosBundleId: platform == TargetPlatform.iOS ? iosBundleId : null,
    );
  }
}

/// Starts the Firebase app once, for Crashlytics and push alike.
abstract final class FirebaseSetup {
  static Future<bool>? _initialized;

  /// True when this build has Firebase settings and Firebase started. Never
  /// throws: an app that can't reach Firebase still runs, without it.
  static Future<bool> ensureInitialized() => _initialized ??= _initialize();

  static Future<bool> _initialize() async {
    final options = FirebaseConfig.forPlatform(defaultTargetPlatform);
    if (options == null) return false;
    try {
      await Firebase.initializeApp(options: options);
      return true;
    } catch (error, stack) {
      debugPrint('Firebase is off: $error\n$stack');
      return false;
    }
  }
}
