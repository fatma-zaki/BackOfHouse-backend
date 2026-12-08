import 'package:flutter/foundation.dart';

import 'app_environment.dart';

/// Compile-time configuration, resolved from `--dart-define` values.
///
/// Nothing here is read from a bundled `.env` file on purpose: values baked in
/// with `--dart-define` cannot be edited by unpacking the APK, and the
/// `--dart-define-from-file` JSON files under `config/` keep the commands short.
///
/// Run with:
///   flutter run --dart-define-from-file=config/dev.json
abstract final class AppConfig {
  static const String appName = 'Back Of House';

  /// A release build with no `APP_ENV` is treated as production, so a
  /// forgotten define can never ship a dev build to the stores.
  static final AppEnvironment environment = AppEnvironment.fromName(
    const String.fromEnvironment(
      'APP_ENV',
      defaultValue: kReleaseMode ? 'prod' : 'dev',
    ),
  );

  /// Root of the app API surface (`contracts/app/openapi.yaml`, ADR-031).
  /// Every path in `ApiEndpoints` is relative to it.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://backofhouse.space/api/app/v1',
  );

  /// Public marketing site, used for Terms, Privacy and "read on web" links.
  static const String webBaseUrl = String.fromEnvironment(
    'WEB_BASE_URL',
    defaultValue: 'https://backofhouse.space',
  );

  static const String termsUrl = '$webBaseUrl/terms-and-conditions';
  static const String privacyUrl = '$webBaseUrl/privacy-policy';

  /// Request logging (method, path, status, timing, error code and trace id;
  /// never bodies or headers). Always off in production.
  static final bool enableNetworkLogging = resolveNetworkLogging(
    requested: const bool.fromEnvironment(
      'ENABLE_NETWORK_LOGGING',
      defaultValue: true,
    ),
    environment: environment,
  );

  /// Serve repositories from in-memory mock data sources instead of the API.
  /// On by default in dev so a bare `flutter run` works without a backend;
  /// `config/dev-api.json` switches it off. Staging and production always
  /// talk to the API, whatever the define says. Tests and goldens build the
  /// mock sources directly.
  static final bool useMockData = resolveMockData(
    requested: const bool.fromEnvironment('USE_MOCK_DATA', defaultValue: true),
    environment: environment,
  );

  @visibleForTesting
  static bool resolveMockData({
    required bool requested,
    required AppEnvironment environment,
  }) => requested && environment.isDev;

  @visibleForTesting
  static bool resolveNetworkLogging({
    required bool requested,
    required AppEnvironment environment,
  }) => requested && !environment.isProd;

  static const Duration connectTimeout = Duration(seconds: 20);
  static const Duration receiveTimeout = Duration(seconds: 30);

  /// Title shown in the task switcher.
  static String get appTitle => '$appName${environment.titleSuffix}';
}
