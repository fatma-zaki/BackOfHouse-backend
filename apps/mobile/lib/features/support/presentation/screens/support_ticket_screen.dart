import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/app_routes.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_icons.dart';
import '../../../../core/extensions/context_extensions.dart';
import '../../../../core/l10n/l10n_messages.dart';
import '../../../../core/network/api_exception.dart';
import '../../../../core/utils/date_formats.dart';
import '../../../../core/widgets/widgets.dart';
import '../../domain/support.dart';
import '../controllers/support_providers.dart';
import '../widgets/support_widgets.dart';

/// One support request: the conversation, a reply box while it is not
/// closed, and a rating once it is solved.
class SupportTicketScreen extends ConsumerWidget {
  const SupportTicketScreen({super.key, required this.ticketId});

  final String ticketId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final value = ref.watch(supportTicketProvider(ticketId));
    final detail = value.value;

    return BOHScaffold(
      appBar: BOHAppBar(
        title: detail == null
            ? l10n.supportTitle
            : l10n.supportTicketNumber(detail.ticket.number),
      ),
      bottomNavigationBar: detail != null && !detail.ticket.status.canReply
          ? BOHActionBar(
              child: BOHButton(
                label: l10n.supportNewRequest,
                leadingIcon: AppIcons.plus,
                trailingIcon: null,
                onPressed: () => context.pushReplacement(AppRoutes.supportNew),
              ),
            )
          : null,
      body: switch (value) {
        AsyncData(value: final detail) => Column(
          children: [
            Expanded(
              child: BOHRefresh(
                onRefresh: () =>
                    ref.refresh(supportTicketProvider(ticketId).future),
                child: _Conversation(detail: detail),
              ),
            ),
            if (detail.ticket.status.canReply) _ReplyBox(ticketId: ticketId),
          ],
        ),
        AsyncError(:final error) => BOHErrorState(
          error: error,
          onRetry: () => ref.invalidate(supportTicketProvider(ticketId)),
        ),
        _ => const BOHLoadingState(),
      },
    );
  }
}

class _Conversation extends StatelessWidget {
  const _Conversation({required this.detail});

  final SupportTicketDetail detail;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ticket = detail.ticket;

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: BOHScaffold.screenPadding.add(
        const EdgeInsets.only(top: AppSpacing.s8, bottom: AppSpacing.s24),
      ),
      children: [
        Text(ticket.subject, style: context.text.h2),
        const SizedBox(height: AppSpacing.s8),
        Row(
          children: [
            SupportStatusTag(ticket.status),
            const SizedBox(width: AppSpacing.s8),
            Expanded(
              child: Text(
                ticket.category.label(l10n),
                style: context.text.caption,
              ),
            ),
          ],
        ),
        if (ticket.status == SupportTicketStatus.waitingOnMember) ...[
          const SizedBox(height: AppSpacing.s14),
          BOHBanner(
            l10n.supportWaitingNote,
            tone: BOHBannerTone.warning,
            icon: AppIcons.info,
          ),
        ],
        if (ticket.status == SupportTicketStatus.closed) ...[
          const SizedBox(height: AppSpacing.s14),
          BOHBanner(
            l10n.supportClosedNote,
            tone: BOHBannerTone.info,
            icon: AppIcons.info,
          ),
        ],
        const SizedBox(height: AppSpacing.s16),
        for (final message in detail.messages) ...[
          _Bubble(message: message),
          const SizedBox(height: AppSpacing.s10),
        ],
        if (ticket.canRate) ...[
          const SizedBox(height: AppSpacing.s6),
          _RateCard(ticketId: ticket.id),
        ] else if (ticket.rating != null) ...[
          const SizedBox(height: AppSpacing.s6),
          BOHBanner(
            ticket.rating == SupportRating.good
                ? l10n.supportRatedGood
                : l10n.supportRatedBad,
            tone: BOHBannerTone.success,
            icon: ticket.rating == SupportRating.good
                ? AppIcons.thumbsUp
                : AppIcons.thumbsDown,
          ),
        ],
      ],
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message});

  final SupportMessage message;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final mine = message.fromMe;
    final time =
        '${AppDateFormats.monthDayShort(context).format(message.createdAt)}, '
        '${AppDateFormats.time(context).format(message.createdAt)}';

    return Align(
      alignment: mine
          ? AlignmentDirectional.centerEnd
          : AlignmentDirectional.centerStart,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.82,
        ),
        child: Container(
          padding: const EdgeInsets.all(AppSpacing.s12),
          decoration: BoxDecoration(
            color: mine ? c.primaryWash : c.surface,
            border: Border.all(color: mine ? c.primaryTint : c.border),
            borderRadius: BorderRadiusDirectional.only(
              topStart: const Radius.circular(16),
              topEnd: const Radius.circular(16),
              bottomStart: Radius.circular(mine ? 16 : 4),
              bottomEnd: Radius.circular(mine ? 4 : 16),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (!mine) ...[
                    Icon(AppIcons.support, size: 14, color: c.primaryText),
                    const SizedBox(width: AppSpacing.s4),
                  ],
                  Flexible(
                    child: Text(
                      message.authorName,
                      overflow: TextOverflow.ellipsis,
                      style: context.text.labelMedium,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.s4),
              SelectableText(message.body, style: context.text.bodyLarge),
              if (message.attachments.isNotEmpty)
                SupportMessageAttachments(attachments: message.attachments),
              const SizedBox(height: AppSpacing.s6),
              Text(time, style: context.text.caption),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReplyBox extends ConsumerStatefulWidget {
  const _ReplyBox({required this.ticketId});

  final String ticketId;

  @override
  ConsumerState<_ReplyBox> createState() => _ReplyBoxState();
}

class _ReplyBoxState extends ConsumerState<_ReplyBox> {
  final _controller = TextEditingController();
  final List<SupportAttachment> _attachments = [];
  var _uploading = false;
  var _sending = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  bool get _canSend =>
      !_sending && !_uploading && _controller.text.trim().isNotEmpty;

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
    final provider = supportTicketProvider(widget.ticketId);
    try {
      await ref
          .read(provider.notifier)
          .reply(
            _controller.text,
            attachmentIds: [for (final a in _attachments) a.id],
          );
      _controller.clear();
      _attachments.clear();
      if (mounted) FocusScope.of(context).unfocus();
    } on ApiException catch (error) {
      // Closed meanwhile by the support team: show it as closed.
      final closed = error.code == 'INVALID_TRANSITION';
      if (closed) ref.invalidate(provider);
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text(closed ? l10n.supportClosedNote : l10n.error(error)),
          ),
        );
    } catch (error) {
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(l10n.error(error))));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final c = context.colors;

    return DecoratedBox(
      decoration: BoxDecoration(
        color: c.surface,
        border: Border(top: BorderSide(color: c.border)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.s12,
            AppSpacing.s10,
            AppSpacing.s12,
            AppSpacing.s10,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_attachments.isNotEmpty) ...[
                SupportPendingAttachments(
                  attachments: _attachments,
                  onRemove: _sending
                      ? null
                      : (a) => setState(() => _attachments.remove(a)),
                ),
                const SizedBox(height: AppSpacing.s8),
              ],
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  BOHIconButton(
                    icon: AppIcons.attach,
                    semanticLabel: l10n.supportAttach,
                    size: AppSizes.inputHeight,
                    onPressed:
                        _sending ||
                            _uploading ||
                            _attachments.length >= SupportRules.maxAttachments
                        ? null
                        : _attach,
                  ),
                  const SizedBox(width: AppSpacing.s4),
                  Expanded(
                    child: BOHTextField(
                      controller: _controller,
                      hint: l10n.supportReplyHint,
                      minLines: 1,
                      maxLines: 5,
                      enabled: !_sending,
                      keyboardType: TextInputType.multiline,
                      textCapitalization: TextCapitalization.sentences,
                      inputFormatters: [
                        LengthLimitingTextInputFormatter(
                          SupportRules.messageMaxLength,
                        ),
                      ],
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.s8),
                  BOHIconButton(
                    icon: AppIcons.send,
                    semanticLabel: l10n.supportReplySend,
                    variant: BOHIconButtonVariant.filled,
                    size: AppSizes.inputHeight,
                    onPressed: _canSend ? _send : null,
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RateCard extends ConsumerStatefulWidget {
  const _RateCard({required this.ticketId});

  final String ticketId;

  @override
  ConsumerState<_RateCard> createState() => _RateCardState();
}

class _RateCardState extends ConsumerState<_RateCard> {
  final _comment = TextEditingController();
  SupportRating? _rating;
  var _sending = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _sending = true);
    final messenger = ScaffoldMessenger.of(context);
    final l10n = context.l10n;
    try {
      await ref
          .read(supportTicketProvider(widget.ticketId).notifier)
          .rate(_rating!, comment: _comment.text);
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

    Widget choice(SupportRating rating, String label, IconData icon) =>
        Expanded(
          child: BOHButton(
            label: label,
            variant: _rating == rating
                ? BOHButtonVariant.primary
                : BOHButtonVariant.secondary,
            size: BOHButtonSize.medium,
            leadingIcon: icon,
            trailingIcon: null,
            onPressed: _sending ? null : () => setState(() => _rating = rating),
          ),
        );

    return BOHCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.supportRateTitle, style: context.text.h3),
          const SizedBox(height: AppSpacing.s12),
          Row(
            children: [
              choice(
                SupportRating.good,
                l10n.supportRateGood,
                AppIcons.thumbsUp,
              ),
              const SizedBox(width: AppSpacing.s8),
              choice(
                SupportRating.bad,
                l10n.supportRateBad,
                AppIcons.thumbsDown,
              ),
            ],
          ),
          if (_rating != null) ...[
            const SizedBox(height: AppSpacing.s12),
            BOHTextField(
              controller: _comment,
              hint: l10n.supportRateCommentHint,
              minLines: 2,
              maxLines: 4,
              enabled: !_sending,
              keyboardType: TextInputType.multiline,
              textCapitalization: TextCapitalization.sentences,
              inputFormatters: [
                LengthLimitingTextInputFormatter(
                  SupportRules.ratingCommentMaxLength,
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.s12),
            BOHButton(
              label: l10n.supportRateSubmit,
              size: BOHButtonSize.medium,
              trailingIcon: null,
              isLoading: _sending,
              onPressed: _sending ? null : _submit,
            ),
          ],
        ],
      ),
    );
  }
}
