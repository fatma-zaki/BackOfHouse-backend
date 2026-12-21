import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../config/app_environment.dart';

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

/// Crash and error reporting (Firebase Crashlytics), on in staging and
/// production builds that carry the Firebase settings. Dev builds and tests
/// never report.
///
/// Reported: uncaught Flutter and platform errors, with the environment and
/// the signed-in member's id (an opaque UUID: never a name, email or phone,
/// PDPL). Handled errors the UI already shows (offline, validation, 409) are
/// not crashes and are not sent.
abstract final class CrashReporting {
  static bool _enabled = false;

  /// Whether reports are being sent from this run.
  static bool get enabled => _enabled;

  @visibleForTesting
  static bool shouldReport({
    required AppEnvironment environment,
    required bool configured,
  }) => configured && !environment.isDev;

  /// Call once, before `runApp`. Never throws: an app that can't reach
  /// Firebase still starts.
  static Future<void> init() async {
    final options = FirebaseConfig.forPlatform(defaultTargetPlatform);
    if (!shouldReport(
      environment: AppConfig.environment,
      configured: options != null,
    )) {
      return;
    }
    try {
      await Firebase.initializeApp(options: options);
      final crashlytics = FirebaseCrashlytics.instance;
      await crashlytics.setCrashlyticsCollectionEnabled(true);
      await crashlytics.setCustomKey('environment', AppConfig.environment.name);

      final previous = FlutterError.onError;
      FlutterError.onError = (details) {
        previous?.call(details);
        crashlytics.recordFlutterFatalError(details);
      };
      PlatformDispatcher.instance.onError = (error, stack) {
        crashlytics.recordError(error, stack, fatal: true);
        return true;
      };
      _enabled = true;
    } catch (error, stack) {
      debugPrint('Crash reporting is off: $error\n$stack');
    }
  }

  /// Ties later reports to the signed-in member (their id only), or clears
  /// it on sign-out.
  static void setUser(String? userId) {
    if (!_enabled) return;
    unawaited(FirebaseCrashlytics.instance.setUserIdentifier(userId ?? ''));
  }
}
