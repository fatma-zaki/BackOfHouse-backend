import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_icons.dart';
import '../../../../core/extensions/context_extensions.dart';
import '../../../../core/l10n/generated/app_localizations.dart';
import '../../../../core/l10n/l10n_messages.dart';
import '../../../../core/widgets/widgets.dart';
import '../../data/support_data.dart';
import '../../domain/support.dart';

extension SupportCategoryLabel on SupportCategory {
  String label(AppLocalizations l10n) => switch (this) {
    SupportCategory.points => l10n.supportCategoryPoints,
    SupportCategory.account => l10n.supportCategoryAccount,
    SupportCategory.verification => l10n.supportCategoryVerification,
    SupportCategory.company => l10n.supportCategoryCompany,
    SupportCategory.other => l10n.supportCategoryOther,
  };
}

/// Where a request stands. "Awaiting your reply" is the one to act on.
class SupportStatusTag extends StatelessWidget {
  const SupportStatusTag(this.status, {super.key});

  final SupportTicketStatus status;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final (label, variant) = switch (status) {
      SupportTicketStatus.open => (l10n.supportStatusOpen, BOHTagVariant.soft),
      SupportTicketStatus.waitingOnMember => (
        l10n.supportStatusWaiting,
        BOHTagVariant.warning,
      ),
      SupportTicketStatus.solved => (
        l10n.supportStatusSolved,
        BOHTagVariant.success,
      ),
      SupportTicketStatus.closed => (
        l10n.supportStatusClosed,
        BOHTagVariant.neutral,
      ),
    };
    return BOHTag(label, variant: variant, uppercase: false);
  }
}

/// Picks a PDF, JPEG or PNG and uploads it for a support message. Returns
/// null when the member cancels or the upload fails (the reason is shown).
Future<SupportAttachment?> pickSupportAttachment(
  BuildContext context,
  WidgetRef ref,
) async {
  final messenger = ScaffoldMessenger.of(context);
  final l10n = context.l10n;
  void show(String message) => messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));

  final picked = await FilePicker.platform.pickFiles(
    type: FileType.custom,
    allowedExtensions: SupportRules.fileExtensions,
    withData: true,
  );
  final file = picked?.files.singleOrNull;
  if (file == null) return null;
  if (file.size > SupportRules.maxFileBytes) {
    show(l10n.supportFileTooLarge(file.name));
    return null;
  }
  try {
    return await ref
        .read(supportRepositoryProvider)
        .uploadAttachment(fileName: file.name, bytes: file.bytes ?? const []);
  } catch (error) {
    show(l10n.error(error));
    return null;
  }
}

/// Files picked for a message that is not sent yet, each removable.
class SupportPendingAttachments extends StatelessWidget {
  const SupportPendingAttachments({
    super.key,
    required this.attachments,
    required this.onRemove,
  });

  final List<SupportAttachment> attachments;
  final ValueChanged<SupportAttachment>? onRemove;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Wrap(
      spacing: AppSpacing.s8,
      runSpacing: AppSpacing.s8,
      children: [
        for (final a in attachments)
          InputChip(
            avatar: const Icon(AppIcons.file, size: 16),
            label: Text(a.name, overflow: TextOverflow.ellipsis),
            deleteButtonTooltipMessage: l10n.supportAttachRemove(a.name),
            onDeleted: onRemove == null ? null : () => onRemove!(a),
          ),
      ],
    );
  }
}

/// Files on a sent message; tapping one opens its short-lived link.
class SupportMessageAttachments extends StatelessWidget {
  const SupportMessageAttachments({super.key, required this.attachments});

  final List<SupportAttachment> attachments;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final a in attachments)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.s6),
            child: InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: a.url.isEmpty
                  ? null
                  : () => launchUrl(
                      Uri.parse(a.url),
                      mode: LaunchMode.externalApplication,
                    ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(AppIcons.attach, size: 15, color: c.primaryText),
                  const SizedBox(width: AppSpacing.s4),
                  Flexible(
                    child: Text(
                      a.name,
                      overflow: TextOverflow.ellipsis,
                      style: context.text.label.copyWith(
                        color: c.primaryText,
                        decoration: TextDecoration.underline,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
