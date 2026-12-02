import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/constants/app_icons.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../core/widgets/widgets.dart';
import 'meta_providers.dart';

/// Replaces the whole app with an "update required" screen when this build
/// is below the minimum supported version. Until the check answers, and
/// whenever it fails, the app shows as usual.
class UpdateGate extends ConsumerWidget {
  const UpdateGate({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final policy = ref.watch(blockingUpdateProvider).value;
    if (policy == null) return child;

    final l10n = context.l10n;
    return BOHScaffold(
      body: SafeArea(
        child: Center(
          child: BOHEmptyState(
            icon: AppIcons.download,
            title: l10n.updateRequiredTitle,
            message: l10n.updateRequiredMessage,
            actionLabel: policy.updateUrl.isEmpty
                ? null
                : l10n.updateRequiredAction,
            onAction: () => launchUrl(
              Uri.parse(policy.updateUrl),
              mode: LaunchMode.externalApplication,
            ),
          ),
        ),
      ),
    );
  }
}
