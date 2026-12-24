import 'dart:async';

import 'package:backofhouse/app/router/app_routes.dart';
import 'package:backofhouse/core/push/push_messaging.dart';
import 'package:backofhouse/core/push/push_registration.dart';
import 'package:backofhouse/features/auth/domain/account_type.dart';
import 'package:backofhouse/features/notifications/presentation/push_routes.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

/// The phone's push service, scripted.
class _FakeMessaging implements PushMessaging {
  bool available = true;
  bool allowed = true;
  String? current = 'tok:1/a+b';
  int deletes = 0;
  final refreshes = StreamController<String>.broadcast();

  @override
  Future<bool> start() async => available;
  @override
  Future<bool> requestPermission() async => allowed;
  @override
  Future<String?> token() async => current;
  @override
  Stream<String> get tokenRefreshes => refreshes.stream;
  @override
  Future<void> deleteToken() async => deletes++;
  @override
  Future<PushMessage?> launchMessage() async => null;
  @override
  Stream<PushMessage> get opened => const Stream.empty();
  @override
  Stream<PushMessage> get received => const Stream.empty();
}

PushMessage _push(String type, String targetType, [String id = '']) =>
    PushMessage(
      data: {
        'notification_id': 'n1',
        'type': type,
        'target_type': targetType,
        'target_id': id,
      },
    );

void main() {
  group('registration (PUT/DELETE /me/devices)', () {
    late FakeBackend backend;
    late _FakeMessaging messaging;

    setUp(() {
      backend = FakeBackend((_) => (status: 204, body: null));
      messaging = _FakeMessaging();
    });

    PushRegistration registration({
      TargetPlatform platform = TargetPlatform.android,
    }) => PushRegistration(messaging, fakeApiClient(backend), platform);

    test(
      'registers the phone after sign-in, and again on a new token',
      () async {
        final push = registration(platform: TargetPlatform.iOS);
        await push.register();

        expect(backend.last.method, 'PUT');
        expect(backend.last.path, '/me/devices');
        expect(backend.last.data, {'token': 'tok:1/a+b', 'platform': 'IOS'});

        messaging.refreshes.add('tok:2');
        await pumpEventQueue();
        expect(backend.requests, hasLength(2));
        expect(backend.last.data, {'token': 'tok:2', 'platform': 'IOS'});
      },
    );

    test('sign-out removes the phone (token URL-encoded) and deletes the '
        'token, so the next account on the phone gets a fresh one', () async {
      final push = registration();
      await push.register();
      await push.forget();

      expect(backend.last.method, 'DELETE');
      expect(backend.last.path, '/me/devices/tok%3A1%2Fa%2Bb');
      expect(messaging.deletes, 1);

      // Refreshes after sign-out are not sent.
      messaging.refreshes.add('tok:3');
      await pumpEventQueue();
      expect(backend.requests, hasLength(2));
    });

    test('a member who declines notifications is not registered', () async {
      messaging.allowed = false;
      await registration().register();
      expect(backend.requests, isEmpty);
    });

    test('nothing is sent without Firebase, with mock data, or on other '
        'platforms; sign-out still works', () async {
      messaging.available = false;
      await registration().register();
      await PushRegistration(
        messaging,
        null,
        TargetPlatform.android,
      ).register();
      messaging.available = true;
      await registration(platform: TargetPlatform.windows).register();
      expect(backend.requests, isEmpty);

      await registration().forget();
      expect(backend.requests, isEmpty);
    });

    test('a failing server never breaks sign-in or sign-out', () async {
      backend = FakeBackend((_) => (status: 500, body: null));
      final push = registration();
      await push.register();
      await push.forget();
      expect(messaging.deletes, 0, reason: 'never registered, nothing to drop');
    });
  });

  group('a tapped push opens', () {
    test('for an individual: the opportunity, event or article itself', () {
      const me = AccountType.individual;
      expect(
        pushRoute(_push('application.status_changed', 'OPPORTUNITY', 'o1'), me),
        AppRoutes.opportunity('o1'),
      );
      expect(
        pushRoute(_push('event.reminder', 'EVENT', 'e1'), me),
        AppRoutes.event('e1'),
      );
      expect(
        pushRoute(_push('verification.approved', 'PROFILE'), me),
        AppRoutes.profile,
      );
      expect(
        pushRoute(_push('support.replied', 'SUPPORT_TICKET', 't1'), me),
        AppRoutes.supportTicket('t1'),
      );
      // Announcements and anything new: the notification list.
      expect(
        pushRoute(_push('broadcast.announcement', 'BROADCAST', 'b1'), me),
        AppRoutes.notifications,
      );
      expect(pushRoute(const PushMessage(), me), AppRoutes.notifications);
    });

    test('for a company: its own listing or supplier request', () {
      const company = AccountType.company;
      expect(
        pushRoute(_push('opportunity.approved', 'OPPORTUNITY', 'o1'), company),
        AppRoutes.companyOpportunity('o1'),
      );
      expect(
        pushRoute(
          _push('supplier.response_received', 'OPPORTUNITY', 'r1'),
          company,
        ),
        AppRoutes.companySupplierRequest('r1'),
      );
      expect(
        pushRoute(_push('support.solved', 'SUPPORT_TICKET', 't1'), company),
        AppRoutes.supportTicket('t1'),
      );
      expect(
        pushRoute(_push('broadcast.announcement', 'BROADCAST'), company),
        AppRoutes.companyHome,
      );
    });
  });
}
