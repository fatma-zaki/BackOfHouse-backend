import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/app_routes.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_icons.dart';
import '../../../../core/extensions/context_extensions.dart';
import '../../../../core/l10n/l10n_messages.dart';
import '../../../../core/widgets/widgets.dart';
import '../../domain/support.dart';
import '../controllers/support_providers.dart';
import '../widgets/support_widgets.dart';

/// Help & support: the member's requests and a way to open a new one.
/// Individuals and company accounts alike; a company's requests are shared
/// by its team.
class SupportScreen extends ConsumerWidget {
  const SupportScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final tickets = ref.watch(supportTicketsProvider);

    return BOHScaffold(
      appBar: BOHAppBar(title: l10n.supportTitle),
      bottomNavigationBar: BOHActionBar(
        child: BOHButton(
          label: l10n.supportNewRequest,
          leadingIcon: AppIcons.plus,
          trailingIcon: null,
          onPressed: () => context.push(AppRoutes.supportNew),
        ),
      ),
      body: BOHRefresh(
        onRefresh: () => ref.refresh(supportTicketsProvider.future),
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            BOHSliverPadding(
              top: AppSpacing.s8,
              sliver: SliverToBoxAdapter(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    BOHBanner(
                      l10n.supportIntro,
                      tone: BOHBannerTone.info,
                      icon: AppIcons.clock,
                    ),
                    const SizedBox(height: AppSpacing.s20),
                    Text(l10n.supportMyRequests, style: context.text.h3),
                    const SizedBox(height: AppSpacing.s10),
                  ],
                ),
              ),
            ),
            BOHSliverPadding(
              sliver: BOHPagedSliverList<SupportTicket>(
                state: tickets,
                spacing: AppSpacing.s10,
                emptyIcon: AppIcons.support,
                emptyTitle: l10n.supportEmptyTitle,
                emptyMessage: l10n.supportEmptyMessage,
                onLoadMore: () =>
                    ref.read(supportTicketsProvider.notifier).loadMore(),
                onRetry: () => ref.invalidate(supportTicketsProvider),
                itemBuilder: (context, ticket, i) => BOHFadeSlide(
                  delay: BOHFadeSlide.stagger(i),
                  child: SupportTicketCard(
                    ticket: ticket,
                    onTap: () =>
                        context.push(AppRoutes.supportTicket(ticket.id)),
                  ),
                ),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: AppSpacing.s32)),
          ],
        ),
      ),
    );
  }
}

class SupportTicketCard extends StatelessWidget {
  const SupportTicketCard({super.key, required this.ticket, this.onTap});

  final SupportTicket ticket;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return BOHCard(
      onTap: onTap,
      semanticLabel:
          '${l10n.supportTicketNumber(ticket.number)}, '
          '${ticket.subject}',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  l10n.supportTicketNumber(ticket.number),
                  style: context.text.caption,
                ),
              ),
              SupportStatusTag(ticket.status),
            ],
          ),
          const SizedBox(height: AppSpacing.s6),
          Text(
            ticket.subject,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: context.text.itemTitle,
          ),
          const SizedBox(height: AppSpacing.s6),
          Text(
            '${ticket.category.label(l10n)} · '
            '${l10n.supportLastActivity(l10n.relativeTime(ticket.lastMessageAt))}',
            style: context.text.caption,
          ),
        ],
      ),
    );
  }
}
