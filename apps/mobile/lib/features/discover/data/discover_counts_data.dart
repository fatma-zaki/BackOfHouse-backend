import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../events/data/events_data.dart';
import '../../opportunities/data/opportunities_data.dart';

/// Directory sizes shown on the Discover tiles.
typedef DirectoryCounts = ({
  int companies,
  int professionals,
  int events,
  int opportunities,
});

abstract interface class DiscoverCountsSource {
  Future<DirectoryCounts> counts();
}

/// One call for all four tiles (`GET /discover/counts`).
class DiscoverCountsRemoteSource implements DiscoverCountsSource {
  const DiscoverCountsRemoteSource(this._api);

  final ApiClient _api;

  @override
  Future<DirectoryCounts> counts() async {
    final json = ApiEnvelope.data(
      await _api.get<dynamic>(ApiEndpoints.discoverCounts),
    );
    int count(String key) => (json[key] as num?)?.toInt() ?? 0;
    return (
      companies: count('companies'),
      professionals: count('professionals'),
      events: count('events'),
      opportunities: count('opportunities'),
    );
  }
}

/// Sample sizes: the directories are larger than their sample lists.
class DiscoverCountsMockSource implements DiscoverCountsSource {
  const DiscoverCountsMockSource({
    required this.upcomingEvents,
    required this.activeOpportunities,
  });

  final Future<int> Function() upcomingEvents;
  final Future<int> Function() activeOpportunities;

  @override
  Future<DirectoryCounts> counts() async {
    final (events, opportunities) = await (
      upcomingEvents(),
      activeOpportunities(),
    ).wait;
    return (
      companies: 840,
      professionals: 4200,
      events: events,
      opportunities: opportunities,
    );
  }
}

final discoverCountsSourceProvider = Provider<DiscoverCountsSource>((ref) {
  if (!AppConfig.useMockData) {
    return DiscoverCountsRemoteSource(ref.watch(apiClientProvider));
  }
  return DiscoverCountsMockSource(
    upcomingEvents: () => ref.read(eventsRepositoryProvider).countUpcoming(),
    activeOpportunities: () =>
        ref.read(opportunitiesRepositoryProvider).countActive(),
  );
});
