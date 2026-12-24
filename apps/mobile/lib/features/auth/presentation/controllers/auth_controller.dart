import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/router/auth_guard.dart';
import '../../../../core/network/api_exception.dart';
import '../../../../core/push/push_registration.dart';
import '../../../profile/domain/profile_status.dart';
import '../../data/auth_repository_impl.dart';
import '../../domain/account_details.dart';
import '../../domain/account_type.dart';
import '../../domain/app_user.dart';

/// Owns the session. `null` data means "signed out".
class AuthController extends AsyncNotifier<AppUser?> {
  AppLifecycleListener? _resumeListener;

  @override
  Future<AppUser?> build() async {
    ref.onDispose(_stopRetrying);
    final repository = ref.watch(authRepositoryProvider);
    try {
      return await repository.restoreSession();
    } on ApiException catch (e) {
      debugPrint('Session restore failed: ${e.type}');
      // Offline with a saved session: open with the saved user and check
      // with the server when the app comes back to the foreground.
      if (e.isOffline) {
        final cached = await repository.cachedUser();
        if (cached != null) {
          _resumeListener = AppLifecycleListener(
            onResume: () => unawaited(revalidate()),
          );
          return cached;
        }
      }
      // Anything else (expired session, server error) must not wedge the
      // app in an error state: the user simply starts signed out.
      return null;
    }
  }

  /// Re-reads a session that was opened offline from the device cache.
  /// Still offline: keeps it. Rejected by the server: signs out.
  @visibleForTesting
  Future<void> revalidate() async {
    if (_resumeListener == null) return;
    try {
      final user = await ref.read(authRepositoryProvider).restoreSession();
      _stopRetrying();
      state = AsyncData(user);
    } on ApiException catch (e) {
      if (e.isOffline) return;
      _stopRetrying();
      state = const AsyncData(null);
    }
  }

  void _stopRetrying() {
    _resumeListener?.dispose();
    _resumeListener = null;
  }

  Future<void> login({
    required String email,
    required String password,
    bool rememberMe = true,
  }) async {
    // Riverpod carries the previous value into the loading state, so the
    // router sees a submit in flight rather than a session restore.
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref
          .read(authRepositoryProvider)
          .login(email: email, password: password, rememberMe: rememberMe),
    );
  }

  Future<void> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required AccountDetails account,
  }) async {
    // Riverpod carries the previous value into the loading state, so the
    // router sees a submit in flight rather than a session restore.
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref
          .read(authRepositoryProvider)
          .register(
            fullName: fullName,
            email: email,
            phone: phone,
            password: password,
            account: account,
          ),
    );
  }

  Future<void> signInWithPhoneCode({
    required String phone,
    required String code,
  }) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref
          .read(authRepositoryProvider)
          .verifyPhoneCode(phone: phone, code: code),
    );
  }

  /// Reflects a saved profile in the session: name, headline and student
  /// status. Eligibility (e.g. co-op) reads the session, so it follows.
  void applyProfile({
    required String fullName,
    required String headline,
    required ProfileStatus profileStatus,
  }) {
    final user = state.value;
    if (user == null || !user.isIndividual) return;
    final updated = user.copyWith(
      fullName: fullName,
      headline: headline,
      profileStatus: profileStatus,
    );
    state = AsyncData(updated);
    unawaited(ref.read(authRepositoryProvider).rememberUser(updated));
  }

  Future<void> logout() async {
    _stopRetrying();
    // While the session still works: stop pushes to this phone.
    await ref.read(pushRegistrationProvider).forget();
    await ref.read(authRepositoryProvider).logout();
    state = const AsyncData(null);
  }
}

final authControllerProvider = AsyncNotifierProvider<AuthController, AppUser?>(
  AuthController.new,
);

/// Session state reduced to what the router needs. Rebuilds only when the
/// status actually changes, not on every loading tick of a form submit.
/// The signed-in account's type, for routing. Individual while signed out.
final sessionAccountTypeProvider = Provider<AccountType>(
  (ref) => ref.watch(
    authControllerProvider.select(
      (s) => s.value?.accountType ?? AccountType.individual,
    ),
  ),
);

final sessionStatusProvider = Provider<SessionStatus>((ref) {
  final auth = ref.watch(authControllerProvider);
  if (!auth.hasValue && auth.isLoading) return SessionStatus.restoring;
  return auth.value != null
      ? SessionStatus.authenticated
      : SessionStatus.unauthenticated;
});
