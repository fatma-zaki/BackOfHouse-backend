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

  static final AppEnvironment environment = AppEnvironment.fromName(
    const String.fromEnvironment('APP_ENV', defaultValue: 'dev'),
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

  /// Wire-level request/response logging. Never enable for release builds.
  static const bool enableNetworkLogging = bool.fromEnvironment(
    'ENABLE_NETWORK_LOGGING',
    defaultValue: true,
  );

  /// Serve repositories from in-memory mock data sources instead of the API.
  /// On by default so a bare `flutter run` works without a backend.
  /// `config/dev-api.json`, `config/staging.json` and `config/prod.json`
  /// switch it off. Only auth is wired to the API so far; the other features
  /// still read their mocks either way.
  static const bool useMockData = bool.fromEnvironment(
    'USE_MOCK_DATA',
    defaultValue: true,
  );

  static const Duration connectTimeout = Duration(seconds: 20);
  static const Duration receiveTimeout = Duration(seconds: 30);

  /// Title shown in the task switcher.
  static String get appTitle => '$appName${environment.titleSuffix}';
}
