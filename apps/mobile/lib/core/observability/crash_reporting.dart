import 'dart:async';

import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../config/app_environment.dart';
import '../firebase/firebase_setup.dart';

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
    if (!shouldReport(
      environment: AppConfig.environment,
      configured: FirebaseConfig.forPlatform(defaultTargetPlatform) != null,
    )) {
      return;
    }
    if (!await FirebaseSetup.ensureInitialized()) return;
    try {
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
