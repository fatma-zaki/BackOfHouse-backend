import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../../../core/config/app_config.dart';
import '../../../core/l10n/content_language.dart';
import '../data/meta_data.dart';
import '../domain/app_version_policy.dart';
import '../domain/taxonomy.dart';

/// Picker lists in the content language; refetched when it changes, kept
/// for the rest of the session otherwise.
final taxonomyProvider = FutureProvider<Taxonomy>((ref) {
  ref.watch(contentLanguageProvider);
  return ref.watch(metaDataSourceProvider).taxonomy();
});

/// The installed app version, e.g. `1.0.0`.
final installedVersionProvider = FutureProvider<String>(
  (ref) async => (await PackageInfo.fromPlatform()).version,
);

/// The version policy when this build is below the minimum supported
/// version, otherwise `null`.
///
/// Fails open: offline, a server error or an unknown platform never blocks
/// the app. Mock builds skip the check, as there is no store build to send
/// anyone to.
final blockingUpdateProvider = FutureProvider<AppVersionPolicy?>((ref) async {
  final platform = AppPlatform.current;
  if (AppConfig.useMockData || platform == null) return null;
  try {
    final (policy, installed) = await (
      ref.watch(metaDataSourceProvider).appVersion(platform),
      ref.watch(installedVersionProvider.future),
    ).wait;
    return policy.blocks(installed) ? policy : null;
  } catch (e) {
    debugPrint('App version check skipped: $e');
    return null;
  }
});
