import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/router/app_router.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../core/push/push_messaging.dart';
import '../../../core/push/push_registration.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import 'controllers/notifications_providers.dart';
import 'push_routes.dart';

/// Push notifications while an account is signed in: registers the phone,
/// opens the right screen when a push is tapped, and shows a push that
/// arrives while the app is open as a snack bar (the phone shows nothing
/// then).
class PushListener extends ConsumerStatefulWidget {
  const PushListener({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<PushListener> createState() => _PushListenerState();
}

class _PushListenerState extends ConsumerState<PushListener> {
  final _subscriptions = <StreamSubscription<PushMessage>>[];

  /// A push tapped before anyone was signed in (the app was closed): opened
  /// once the session is restored.
  PushMessage? _pending;

  bool get _signedIn => ref.read(authControllerProvider).value != null;

  @override
  void initState() {
    super.initState();
    final messaging = ref.read(pushMessagingProvider);
    _subscriptions
      ..add(messaging.opened.listen(_open))
      ..add(messaging.received.listen(_show));
    unawaited(_openLaunchMessage(messaging));
    if (_signedIn) unawaited(ref.read(pushRegistrationProvider).register());
  }

  Future<void> _openLaunchMessage(PushMessaging messaging) async {
    final launch = await messaging.start()
        ? await messaging.launchMessage()
        : null;
    if (launch != null && mounted) _open(launch);
  }

  @override
  void dispose() {
    for (final s in _subscriptions) {
      unawaited(s.cancel());
    }
    super.dispose();
  }

  void _open(PushMessage push) {
    ref.invalidate(notificationsProvider);
    final user = ref.read(authControllerProvider).value;
    if (user == null) {
      _pending = push;
      return;
    }
    // After the frame: the router may still be leaving the splash screen.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(routerProvider).push(pushRoute(push, user.accountType));
    });
  }

  void _show(PushMessage push) {
    ref.invalidate(notificationsProvider);
    final text = [
      push.title,
      push.body,
    ].whereType<String>().where((t) => t.trim().isNotEmpty).join('\n');
    if (text.isEmpty || !_signedIn) return;
    ScaffoldMessenger.maybeOf(context)
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(text, maxLines: 3, overflow: TextOverflow.ellipsis),
          action: SnackBarAction(
            label: context.l10n.actionOpen,
            onPressed: () => _open(push),
          ),
        ),
      );
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(authControllerProvider.select((s) => s.value?.id), (
      previous,
      id,
    ) {
      if (id == null || id == previous) return;
      unawaited(ref.read(pushRegistrationProvider).register());
      final pending = _pending;
      _pending = null;
      if (pending != null) _open(pending);
    });
    return widget.child;
  }
}
