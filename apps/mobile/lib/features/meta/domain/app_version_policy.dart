import 'package:flutter/foundation.dart';

/// The platforms the version policy is published for.
enum AppPlatform {
  ios('IOS'),
  android('ANDROID');

  const AppPlatform(this.wireValue);

  final String wireValue;

  /// The running platform, or `null` where there is no store build.
  static AppPlatform? get current => kIsWeb
      ? null
      : switch (defaultTargetPlatform) {
          TargetPlatform.iOS => ios,
          TargetPlatform.android => android,
          _ => null,
        };
}

/// Minimum supported and latest store version (`GET /meta/app-version`).
@immutable
class AppVersionPolicy {
  const AppVersionPolicy({
    required this.minSupportedVersion,
    required this.latestVersion,
    required this.updateUrl,
  });

  factory AppVersionPolicy.fromJson(Map<String, dynamic> json) =>
      AppVersionPolicy(
        minSupportedVersion:
            (json['min_supported_version'] ?? '0.0.0') as String,
        latestVersion: (json['latest_version'] ?? '0.0.0') as String,
        updateUrl: (json['update_url'] ?? '') as String,
      );

  final String minSupportedVersion;
  final String latestVersion;
  final String updateUrl;

  /// Below the minimum the app blocks and sends the user to [updateUrl].
  bool blocks(String installed) =>
      compareVersions(installed, minSupportedVersion) < 0;

  bool hasUpdate(String installed) =>
      compareVersions(installed, latestVersion) < 0;
}

/// Compares `major.minor.patch` versions. Build (`+12`) and pre-release
/// (`-beta`) suffixes are ignored; missing parts count as 0.
int compareVersions(String a, String b) {
  List<int> parts(String v) => v
      .split(RegExp('[+-]'))
      .first
      .split('.')
      .map((p) => int.tryParse(p.trim()) ?? 0)
      .toList();
  final x = parts(a);
  final y = parts(b);
  for (var i = 0; i < 3; i++) {
    final d = (i < x.length ? x[i] : 0).compareTo(i < y.length ? y[i] : 0);
    if (d != 0) return d;
  }
  return 0;
}
