import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/app_routes.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_icons.dart';
import '../../../../core/extensions/context_extensions.dart';
import '../../../../core/l10n/l10n_messages.dart';
import '../../../../core/widgets/widgets.dart';
import '../../data/support_data.dart';
import '../../domain/support.dart';
import '../controllers/support_providers.dart';
import '../widgets/support_widgets.dart';

/// Opens a support request: a topic, a subject, the first message and up
/// to three files.
class NewSupportTicketScreen extends ConsumerStatefulWidget {
  const NewSupportTicketScreen({super.key});

  @override
  ConsumerState<NewSupportTicketScreen> createState() =>
      _NewSupportTicketScreenState();
}

class _NewSupportTicketScreenState
    extends ConsumerState<NewSupportTicketScreen> {
  final _subject = TextEditingController();
  final _message = TextEditingController();
  SupportCategory? _category;
  final List<SupportAttachment> _attachments = [];
  var _uploading = false;
  var _sending = false;

  @override
  void dispose() {
    _subject.dispose();
    _message.dispose();
    super.dispose();
  }

  bool get _ready =>
      _category != null &&
      _subject.text.trim().isNotEmpty &&
      _message.text.trim().isNotEmpty &&
      !_uploading &&
      !_sending;

  Future<void> _attach() async {
    setState(() => _uploading = true);
    final attachment = await pickSupportAttachment(context, ref);
    if (!mounted) return;
    setState(() {
      _uploading = false;
      if (attachment != null) _attachments.add(attachment);
    });
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    final messenger = ScaffoldMessenger.of(context);
    final l10n = context.l10n;
    try {
      final detail = await ref
          .read(supportRepositoryProvider)
          .open(
            subject: _subject.text,
            category: _category!,
            message: _message.text,
            attachmentIds: [for (final a in _attachments) a.id],
          );
      ref.invalidate(supportTicketsProvider);
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(l10n.supportSent)));
      if (mounted) {
        context.pushReplacement(AppRoutes.supportTicket(detail.ticket.id));
      }
    } catch (error) {
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(l10n.error(error))));
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final busy = _sending || _uploading;

    return BOHScaffold(
      appBar: BOHAppBar(title: l10n.supportNewRequest),
      bottomNavigationBar: BOHActionBar(
        child: BOHButton(
          label: l10n.supportSend,
          trailingIcon: null,
          leadingIcon: AppIcons.send,
          isLoading: _sending,
          onPressed: _ready ? _send : null,
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.formHorizontal,
          AppSpacing.s8,
          AppSpacing.formHorizontal,
          AppSpacing.s32,
        ),
        children: [
          Text(l10n.supportCategoryLabel, style: context.text.label),
          const SizedBox(height: AppSpacing.s8),
          Wrap(
            spacing: AppSpacing.s8,
            runSpacing: AppSpacing.s8,
            children: [
              for (final category in SupportCategory.values)
                BOHCategoryChip(
                  label: category.label(l10n),
                  selected: _category == category,
                  onSelected: busy
                      ? null
                      : () => setState(() => _category = category),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.s20),
          BOHTextField(
            controller: _subject,
            label: l10n.supportSubjectLabel,
            hint: l10n.supportSubjectHint,
            enabled: !_sending,
            textCapitalization: TextCapitalization.sentences,
            textInputAction: TextInputAction.next,
            inputFormatters: [
              LengthLimitingTextInputFormatter(SupportRules.subjectMaxLength),
            ],
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: AppSpacing.s16),
          BOHTextField(
            controller: _message,
            label: l10n.supportMessageLabel,
            hint: l10n.supportMessageHint,
            enabled: !_sending,
            minLines: 5,
            maxLines: 12,
            keyboardType: TextInputType.multiline,
            textCapitalization: TextCapitalization.sentences,
            inputFormatters: [
              LengthLimitingTextInputFormatter(SupportRules.messageMaxLength),
            ],
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: AppSpacing.s16),
          if (_attachments.isNotEmpty) ...[
            SupportPendingAttachments(
              attachments: _attachments,
              onRemove: busy
                  ? null
                  : (a) => setState(() => _attachments.remove(a)),
            ),
            const SizedBox(height: AppSpacing.s10),
          ],
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: BOHButton(
              label: l10n.supportAttach,
              variant: BOHButtonVariant.secondary,
              size: BOHButtonSize.compact,
              leadingIcon: AppIcons.attach,
              trailingIcon: null,
              expand: false,
              isLoading: _uploading,
              onPressed:
                  busy || _attachments.length >= SupportRules.maxAttachments
                  ? null
                  : _attach,
            ),
          ),
          const SizedBox(height: AppSpacing.s6),
          Text(l10n.supportAttachHint, style: context.text.caption),
        ],
      ),
    );
  }
}
