import 'package:add_2_calendar/add_2_calendar.dart' as calendar;
import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

/// Hand-offs to the phone's own apps: the share sheet, maps and the
/// calendar. Behind a provider so tests can record them instead.
class DeviceActions {
  const DeviceActions();

  /// Opens the share sheet. [origin] is where it points from on an iPad,
  /// which refuses to open one without it.
  Future<void> share(String text, {String? subject, Rect? origin}) =>
      SharePlus.instance.share(
        ShareParams(text: text, subject: subject, sharePositionOrigin: origin),
      );

  /// Searches for [place] in the maps app. False when nothing can open it.
  Future<bool> openMap(String place) => launchUrl(
    mapUri(place, defaultTargetPlatform),
    mode: LaunchMode.externalApplication,
  );

  /// Opens the calendar's new-event form, filled in; the member saves it
  /// there. False when no calendar can open it.
  Future<bool> addToCalendar({
    required String title,
    required DateTime start,
    required DateTime end,
    required String location,
    String? description,
  }) async {
    final done = await calendar.Add2Calendar.addEvent2Cal(
      calendar.Event(
        title: title,
        startDate: start,
        endDate: end,
        location: location,
        description: description,
      ),
    );
    // iOS also answers false when the member closes the form without saving,
    // which is not a failure.
    return done || defaultTargetPlatform == TargetPlatform.iOS;
  }

  /// Apple Maps on iOS, Google Maps elsewhere. By name: the API has no
  /// coordinates for a venue.
  @visibleForTesting
  static Uri mapUri(String place, TargetPlatform platform) =>
      platform == TargetPlatform.iOS
      ? Uri.https('maps.apple.com', '/', {'q': place})
      : Uri.https('www.google.com', '/maps/search/', {
          'api': '1',
          'query': place,
        });
}

final deviceActionsProvider = Provider<DeviceActions>(
  (ref) => const DeviceActions(),
);
