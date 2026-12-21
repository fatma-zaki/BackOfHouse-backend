import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import '../constants/app_icons.dart';
import '../extensions/context_extensions.dart';
import '../widgets/widgets.dart';
import 'device_actions.dart';

/// Runs a [DeviceActions] hand-off, with a message when the phone has no app
/// for it.
Future<void> runDeviceAction(
  BuildContext context,
  Future<bool> Function() action,
) async {
  final messenger = ScaffoldMessenger.of(context);
  final message = context.l10n.deviceActionFailed;
  bool opened;
  try {
    opened = await action();
  } catch (error) {
    debugPrint('Device action failed: $error');
    opened = false;
  }
  if (opened) return;
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

/// Shares [title] and [details] as text, signed with the site's address.
/// There are no public pages for single events, opportunities or articles
/// yet; when there are, link to them here.
class ShareButton extends ConsumerWidget {
  const ShareButton({
    super.key,
    required this.title,
    this.details = const [],
    this.variant = BOHIconButtonVariant.plain,
    this.iconSize = 19,
    this.visualSize,
  });

  /// Null while the content is loading: the button is disabled.
  final String? title;

  /// One line each; empty ones are left out.
  final List<String> details;
  final BOHIconButtonVariant variant;
  final double iconSize;
  final double? visualSize;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final title = this.title;

    return BOHIconButton(
      icon: AppIcons.share,
      iconSize: iconSize,
      visualSize: visualSize,
      semanticLabel: l10n.actionShare,
      variant: variant,
      onPressed: title == null
          ? null
          : () => runDeviceAction(context, () async {
              final box = context.findRenderObject() as RenderBox?;
              final text = [
                title,
                ...details.where((line) => line.trim().isNotEmpty),
                '',
                l10n.shareFooter(AppConfig.webBaseUrl),
              ].join('\n');
              await ref
                  .read(deviceActionsProvider)
                  .share(
                    text,
                    subject: title,
                    origin: box == null
                        ? null
                        : box.localToGlobal(Offset.zero) & box.size,
                  );
              return true;
            }),
    );
  }
}
