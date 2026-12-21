import 'dart:async';

import 'package:backofhouse/app/app.dart';
import 'package:backofhouse/app/router/app_routes.dart';
import 'package:backofhouse/core/constants/app_icons.dart';
import 'package:backofhouse/core/device/device_actions.dart';
import 'package:backofhouse/features/auth/data/auth_mock_data_source.dart';
import 'package:backofhouse/features/auth/data/auth_repository_impl.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import '../helpers/test_app.dart';

class _Recorder extends DeviceActions {
  String? shared;
  Rect? origin;
  String? place;
  ({String title, DateTime start, DateTime end, String location})? entry;
  bool opens = true;

  @override
  Future<void> share(String text, {String? subject, Rect? origin}) async {
    shared = text;
    this.origin = origin;
  }

  @override
  Future<bool> openMap(String place) async {
    this.place = place;
    return opens;
  }

  @override
  Future<bool> addToCalendar({
    required String title,
    required DateTime start,
    required DateTime end,
    required String location,
    String? description,
  }) async {
    entry = (title: title, start: start, end: end, location: location);
    return opens;
  }
}

Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 6; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _open(WidgetTester tester, _Recorder device, String route) async {
  tester.view
    ..physicalSize = const Size(393, 852) * 3
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        ...await baseOverrides(),
        authDataSourceProvider.overrideWithValue(
          AuthMockDataSource(latency: Duration.zero),
        ),
        deviceActionsProvider.overrideWithValue(device),
      ],
      child: const BackOfHouseApp(),
    ),
  );
  await _settle(tester);
  await tester.ensureVisible(find.text('Sign in'));
  await tester.tap(find.text('Sign in'));
  await _settle(tester);
  await tester.enterText(find.byType(EditableText).at(0), 'sara@crew.sa');
  await tester.enterText(find.byType(EditableText).at(1), 'abc12345');
  await tester.ensureVisible(find.text('Sign in').first);
  await tester.tap(find.text('Sign in').first);
  await _settle(tester);
  unawaited(GoRouter.of(tester.element(find.text('Profile').last)).push(route));
  await _settle(tester);
}

void main() {
  test('the map link searches by name, in the platform\'s own maps', () {
    const place = 'مركز الرياض, الرياض';
    final ios = DeviceActions.mapUri(place, TargetPlatform.iOS);
    expect(ios.host, 'maps.apple.com');
    expect(ios.queryParameters['q'], place);
    final android = DeviceActions.mapUri(place, TargetPlatform.android);
    expect(android.host, 'www.google.com');
    expect(android.queryParameters, {'api': '1', 'query': place});
  });

  testWidgets('an event is shared as text and its venue opens in maps', (
    tester,
  ) async {
    final device = _Recorder();
    await _open(tester, device, AppRoutes.event('tech-innovation'));

    await tester.tap(find.byIcon(AppIcons.share).last);
    await _settle(tester);
    final lines = device.shared!.split('\n');
    expect(lines, hasLength(5));
    expect(find.text(lines.first), findsWidgets);
    expect(lines.last, contains('https://backofhouse.space'));
    expect(device.origin!.isEmpty, isFalse);

    await tester.ensureVisible(find.text('Map'));
    await tester.tap(find.text('Map'));
    await _settle(tester);
    expect(device.place, lines[2].replaceFirst(' · ', ', '));

    // No maps app: say so rather than do nothing.
    device.opens = false;
    await tester.tap(find.text('Map'));
    await _settle(tester);
    expect(
      find.text("Your phone couldn't open an app for this."),
      findsOneWidget,
    );
  });

  testWidgets('a registered event goes to the calendar', (tester) async {
    final device = _Recorder();
    await _open(tester, device, AppRoutes.eventRegistered('tech-innovation'));

    await tester.tap(find.text('Add to calendar'));
    await _settle(tester);
    final entry = device.entry!;
    expect(find.text(entry.title), findsWidgets);
    expect(entry.end.isAfter(entry.start), isTrue);
    expect(entry.location, isNotEmpty);
  });
}
