import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import '../network/api_client.dart';
import '../network/api_endpoints.dart';
import 'push_messaging.dart';

/// Tells the backend which phone to push to (`PUT /me/devices`) while an
/// account is signed in, and stops it on sign-out.
class PushRegistration {
  /// [_api] is null with mock data: nothing to register with.
  PushRegistration(this._messaging, this._api, this._platform);

  final PushMessaging _messaging;

  final ApiClient? _api;
  final TargetPlatform _platform;

  String? _registered;
  StreamSubscription<String>? _refreshes;

  String? get _platformName => switch (_platform) {
    TargetPlatform.iOS => 'IOS',
    TargetPlatform.android => 'ANDROID',
    _ => null,
  };

  /// After sign-in (or a restored session). Asks for permission the first
  /// time; a member who declines simply gets no pushes. Never throws.
  Future<void> register() async {
    final api = _api;
    if (api == null || _platformName == null) return;
    try {
      if (!await _messaging.start()) return;
      if (!await _messaging.requestPermission()) return;
      final token = await _messaging.token();
      if (token != null) await _send(api, token);
      await _refreshes?.cancel();
      _refreshes = _messaging.tokenRefreshes.listen(
        (token) => unawaited(_send(api, token).catchError((Object _) {})),
      );
    } catch (error) {
      debugPrint('Push registration failed: $error');
    }
  }

  Future<void> _send(ApiClient api, String token) async {
    await api.put<void>(
      ApiEndpoints.myDevices,
      data: {'token': token, 'platform': _platformName},
    );
    _registered = token;
  }

  /// Before sign-out, while the session still works: the backend forgets
  /// the phone, and the token itself is deleted so it can never reach the
  /// next account on this phone even if the call failed. Never throws.
  Future<void> forget() async {
    await _refreshes?.cancel();
    _refreshes = null;
    final token = _registered;
    _registered = null;
    if (token == null) return;
    try {
      await _api
          ?.delete<void>(ApiEndpoints.myDevice(token))
          .timeout(const Duration(seconds: 5));
    } catch (error) {
      debugPrint('Push unregister failed: $error');
    }
    try {
      await _messaging.deleteToken();
    } catch (error) {
      debugPrint('Push token delete failed: $error');
    }
  }
}

final pushRegistrationProvider = Provider<PushRegistration>((ref) {
  final registration = PushRegistration(
    ref.watch(pushMessagingProvider),
    AppConfig.useMockData ? null : ref.watch(apiClientProvider),
    defaultTargetPlatform,
  );
  ref.onDispose(() => unawaited(registration._refreshes?.cancel()));
  return registration;
});
