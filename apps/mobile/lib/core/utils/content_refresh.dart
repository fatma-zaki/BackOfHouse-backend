import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Tells server lists to read again: content added in the admin panel
/// (a new event, a news post) then shows up without a pull to refresh.
///
/// The shell bumps it when the user switches tabs or returns to the app.
/// Providers that `watch` it rebuild in the background and keep showing
/// their previous data until the new data arrives.
class ContentRefresh extends Notifier<int> {
  ContentRefresh({DateTime Function()? clock}) : _clock = clock ?? DateTime.now;

  /// Rapid tab switching re-reads at most this often.
  static const minInterval = Duration(seconds: 30);

  final DateTime Function() _clock;
  late DateTime _last;

  @override
  int build() {
    _last = _clock();
    return 0;
  }

  void bump() {
    final now = _clock();
    if (now.difference(_last) < minInterval) return;
    _last = now;
    state++;
  }
}

final contentRefreshProvider = NotifierProvider<ContentRefresh, int>(
  ContentRefresh.new,
);
