import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_icons.dart';
import '../../../../core/extensions/context_extensions.dart';
import '../../../../core/l10n/l10n_messages.dart';
import '../../../../core/network/api_exception.dart';
import '../../../../core/utils/date_formats.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../auth/presentation/controllers/auth_controller.dart';
import '../../domain/data_request.dart';
import '../controllers/data_requests_controller.dart';

/// Privacy & your data (PDPL): email me a copy of my data, or delete my
/// account. Individuals and company accounts alike. Deleting is the in-app
/// account deletion the App Store and Google Play require.
class PrivacyScreen extends ConsumerStatefulWidget {
  const PrivacyScreen({super.key});

  @override
  ConsumerState<PrivacyScreen> createState() => _PrivacyScreenState();
}

class _PrivacyScreenState extends ConsumerState<PrivacyScreen> {
  DataRequestType? _busy;

  Future<void> _requestCopy() async {
    final l10n = context.l10n;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = DataRequestType.download);
    String message;
    try {
      await ref
          .read(dataRequestsProvider.notifier)
          .submit(DataRequestType.download);
      message = l10n.privacyCopyRequested;
    } catch (error) {
      message = _isConflict(error)
          ? l10n.privacyCopyPending
          : l10n.error(error);
    }
    if (mounted) setState(() => _busy = null);
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _deleteAccount() async {
    final l10n = context.l10n;
    final confirmed = await showBOHSheet<bool>(
      context,
      builder: (sheetContext) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.privacyDeleteConfirmTitle, style: sheetContext.text.h2),
          const SizedBox(height: AppSpacing.s8),
          Text(l10n.privacyDeleteConfirmBody, style: sheetContext.text.body),
          const SizedBox(height: AppSpacing.s20),
          BOHButton(
            label: l10n.privacyDeleteAction,
            variant: BOHButtonVariant.danger,
            leadingIcon: AppIcons.delete,
            trailingIcon: null,
            onPressed: () => Navigator.of(sheetContext).pop(true),
          ),
          const SizedBox(height: AppSpacing.s8),
          BOHButton(
            label: l10n.actionCancel,
            variant: BOHButtonVariant.ghost,
            trailingIcon: null,
            onPressed: () => Navigator.of(sheetContext).pop(false),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = DataRequestType.delete);
    try {
      await ref
          .read(dataRequestsProvider.notifier)
          .submit(DataRequestType.delete);
    } catch (error) {
      // 409: a delete request is already being handled; sign out all the same.
      if (!_isConflict(error)) {
        if (mounted) setState(() => _busy = null);
        messenger
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text(l10n.error(error))));
        return;
      }
    }
    // The account is erased within minutes and its sessions revoked; leave
    // now rather than let the next request fail.
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(l10n.privacyDeleteRequested)));
    await ref.read(authControllerProvider.notifier).logout();
  }

  static bool _isConflict(Object error) =>
      error is ApiException && error.type == ApiErrorType.conflict;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final requests = ref.watch(dataRequestsProvider);

    return BOHScaffold(
      appBar: BOHAppBar(title: l10n.privacyTitle),
      body: switch (requests) {
        AsyncError(:final error) when !requests.hasValue => BOHErrorState(
          error: error,
          onRetry: () => ref.invalidate(dataRequestsProvider),
        ),
        AsyncValue(:final value?) => _Body(
          requests: value,
          busy: _busy,
          onRequestCopy: _requestCopy,
          onDelete: _deleteAccount,
        ),
        _ => const BOHLoadingState(),
      },
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({
    required this.requests,
    required this.busy,
    required this.onRequestCopy,
    required this.onDelete,
  });

  final List<DataRequest> requests;
  final DataRequestType? busy;
  final VoidCallback onRequestCopy;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final isCompany =
        ref.watch(
          authControllerProvider.select((s) => s.value?.isIndividual),
        ) ==
        false;
    final copy = requests.latest(DataRequestType.download);
    final deletion = requests.latest(DataRequestType.delete);
    final copyPending = copy?.status.isOpen ?? false;
    final deletionPending = deletion?.status.isOpen ?? false;
    final linkUntil = copy?.status == DataRequestStatus.done
        ? copy?.expiresAt
        : null;

    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.screenHorizontal,
        AppSpacing.s8,
        AppSpacing.screenHorizontal,
        AppSpacing.s32,
      ),
      children: [
        Text(l10n.privacyIntro, style: context.text.body),
        const SizedBox(height: AppSpacing.s20),
        _Section(
          icon: AppIcons.download,
          title: l10n.privacyCopyTitle,
          body: l10n.privacyCopyBody,
          children: [
            if (copyPending)
              BOHBanner(
                l10n.privacyCopyPending,
                tone: BOHBannerTone.info,
                icon: AppIcons.clock,
              )
            else if (linkUntil != null && linkUntil.isAfter(DateTime.now()))
              BOHBanner(
                l10n.privacyCopySent(
                  AppDateFormats.mediumDate(context).format(linkUntil),
                ),
                tone: BOHBannerTone.success,
                icon: AppIcons.email,
              ),
            if (!copyPending)
              BOHButton(
                label: l10n.privacyCopyAction,
                variant: BOHButtonVariant.secondary,
                leadingIcon: AppIcons.email,
                trailingIcon: null,
                isLoading: busy == DataRequestType.download,
                onPressed: busy == null ? onRequestCopy : null,
              ),
          ],
        ),
        const SizedBox(height: AppSpacing.s16),
        _Section(
          icon: AppIcons.delete,
          title: l10n.privacyDeleteTitle,
          body: isCompany
              ? '${l10n.privacyDeleteBody} ${l10n.privacyDeleteCompanyNote}'
              : l10n.privacyDeleteBody,
          children: [
            if (deletionPending)
              BOHBanner(
                l10n.privacyDeletePending,
                tone: BOHBannerTone.warning,
                icon: AppIcons.clock,
              )
            else
              BOHButton(
                label: l10n.privacyDeleteAction,
                variant: BOHButtonVariant.danger,
                leadingIcon: AppIcons.delete,
                trailingIcon: null,
                isLoading: busy == DataRequestType.delete,
                onPressed: busy == null ? onDelete : null,
              ),
          ],
        ),
      ],
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.icon,
    required this.title,
    required this.body,
    required this.children,
  });

  final IconData icon;
  final String title;
  final String body;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return BOHCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: context.colors.primary),
              const SizedBox(width: AppSpacing.s10),
              Expanded(child: Text(title, style: context.text.itemTitle)),
            ],
          ),
          const SizedBox(height: AppSpacing.s8),
          Text(body, style: context.text.body),
          for (final child in children) ...[
            const SizedBox(height: AppSpacing.s14),
            child,
          ],
        ],
      ),
    );
  }
}
