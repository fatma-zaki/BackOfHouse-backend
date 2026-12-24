import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../firebase/firebase_setup.dart';

/// One push as the app reads it: what the phone showed and the backend's
/// `data` (`notification_id`, `type`, `target_type`, `target_id`; strings,
/// empty when absent).
@immutable
class PushMessage {
  const PushMessage({this.title, this.body, this.data = const {}});

  final String? title;
  final String? body;
  final Map<String, String> data;

  String get type => data['type'] ?? '';
  String get targetType => data['target_type'] ?? '';
  String? get targetId {
    final id = data['target_id'] ?? '';
    return id.isEmpty ? null : id;
  }
}

/// The phone's push service. Firebase Cloud Messaging in builds that carry
/// the Firebase settings; [PushMessaging.off] everywhere else (and in
/// tests), so the rest of the app never checks.
abstract interface class PushMessaging {
  static const PushMessaging off = _NoPush();

  /// Starts the service. False when this build has no push.
  Future<bool> start();

  /// Asks the member (iOS, Android 13+). True when pushes may be shown.
  Future<bool> requestPermission();

  Future<String?> token();

  /// A new token for this phone, to register again.
  Stream<String> get tokenRefreshes;

  /// Invalidates this phone's token, so nothing more reaches it.
  Future<void> deleteToken();

  /// The push the app was opened from, if it was closed.
  Future<PushMessage?> launchMessage();

  /// A push tapped while the app was in the background.
  Stream<PushMessage> get opened;

  /// A push that arrived while the app was open (the phone shows nothing).
  Stream<PushMessage> get received;
}

/// Uses FCM registration tokens, which the backend sends to (HTTP v1
/// `message.token`). firebase_messaging 17 deprecates them in favour of
/// Firebase Installation IDs (`register()`/`onRegistered`), which need an
/// opt-in and a backend that sends by FID; moving is a change of its own.
// ignore_for_file: deprecated_member_use
class FirebasePushMessaging implements PushMessaging {
  FirebaseMessaging get _fcm => FirebaseMessaging.instance;

  static PushMessage _read(RemoteMessage m) => PushMessage(
    title: m.notification?.title,
    body: m.notification?.body,
    data: {for (final e in m.data.entries) e.key: '${e.value ?? ''}'},
  );

  @override
  Future<bool> start() => FirebaseSetup.ensureInitialized();

  @override
  Future<bool> requestPermission() async {
    final settings = await _fcm.requestPermission();
    return settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional;
  }

  @override
  Future<String?> token() => _fcm.getToken();

  @override
  Stream<String> get tokenRefreshes => _fcm.onTokenRefresh;

  @override
  Future<void> deleteToken() => _fcm.deleteToken();

  @override
  Future<PushMessage?> launchMessage() async {
    final message = await _fcm.getInitialMessage();
    return message == null ? null : _read(message);
  }

  @override
  Stream<PushMessage> get opened =>
      FirebaseMessaging.onMessageOpenedApp.map(_read);

  @override
  Stream<PushMessage> get received => FirebaseMessaging.onMessage.map(_read);
}

class _NoPush implements PushMessaging {
  const _NoPush();

  @override
  Future<bool> start() async => false;
  @override
  Future<bool> requestPermission() async => false;
  @override
  Future<String?> token() async => null;
  @override
  Stream<String> get tokenRefreshes => const Stream.empty();
  @override
  Future<void> deleteToken() async {}
  @override
  Future<PushMessage?> launchMessage() async => null;
  @override
  Stream<PushMessage> get opened => const Stream.empty();
  @override
  Stream<PushMessage> get received => const Stream.empty();
}

/// Off unless this build carries the Firebase settings.
final pushMessagingProvider = Provider<PushMessaging>(
  (ref) => FirebaseConfig.forPlatform(defaultTargetPlatform) == null
      ? PushMessaging.off
      : FirebasePushMessaging(),
);
