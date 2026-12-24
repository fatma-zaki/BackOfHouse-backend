import 'package:backofhouse/core/l10n/content_language.dart';
import 'package:backofhouse/core/utils/content_refresh.dart';
import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/events/data/events_data.dart';
import 'package:backofhouse/features/events/domain/event.dart';
import 'package:backofhouse/features/events/presentation/controllers/events_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

Event _event(String id) => EventJson.event({
  'id': id,
  'title': 'Event $id',
  'type': 'FESTIVAL',
  'starts_at': '2027-01-10T06:00:00Z',
  'ends_at': '2027-01-11T15:00:00Z',
  'city': 'Riyadh',
  'venue': 'Boulevard',
  'organizer': 'Midan Events',
  'organizer_verified': true,
  'description': '',
  'topics': <String>[],
  'attendees': 0,
  'image_url': null,
  'is_registered': false,
  'pass_code': null,
  'accredited': false,
  'flagship': false,
  'points_reward': 0,
  'network_peers': 0,
  'match_score': null,
  'speakers': <Object>[],
  'agenda': <Object>[],
});

/// The server: the admin panel adds to [events] behind the app's back.
class _Server implements EventsDataSource {
  final events = [_event('ev1')];
  int listCalls = 0;

  @override
  Future<Paginated<Event>> getEvents(
    EventsQuery query,
    PageRequest request,
  ) async {
    listCalls++;
    return Paginated(items: [...events], page: 1, hasMore: false);
  }

  @override
  Future<Event> getEvent(String id) async =>
      events.firstWhere((e) => e.id == id);

  @override
  Future<Event> setRegistration(String id, {required bool registered}) =>
      throw UnimplementedError();

  @override
  Future<int> countUpcoming() async => events.length;
}

void main() {
  const all = (type: null, query: '');

  late _Server server;
  late DateTime now;
  late ProviderContainer container;

  setUp(() {
    server = _Server();
    now = DateTime(2026, 12, 24, 10);
    container = ProviderContainer(
      overrides: [
        eventsDataSourceProvider.overrideWithValue(server),
        contentLanguageProvider.overrideWithValue('en'),
        contentRefreshProvider.overrideWith(
          () => ContentRefresh(clock: () => now),
        ),
      ],
    );
    addTearDown(container.dispose);
  });

  List<String> ids(AsyncValue<PagedState<Event>> s) => [
    for (final e in s.value?.items ?? const <Event>[]) e.id,
  ];

  test('an event added on the server shows up after a refresh signal, '
      'and the old list stays on screen meanwhile', () async {
    final sub = container.listen(eventsProvider(all), (_, _) {});
    addTearDown(sub.close);
    await container.read(eventsProvider(all).future);
    expect(ids(sub.read()), ['ev1']);

    server.events.add(_event('ev2'));
    now = now.add(ContentRefresh.minInterval);
    container.read(contentRefreshProvider.notifier).bump();

    // Reloading in the background: still the previous list, no skeleton.
    final reloading = container.read(eventsProvider(all));
    expect(reloading.isLoading, isTrue);
    expect(ids(reloading), ['ev1']);

    await container.read(eventsProvider(all).future);
    expect(ids(container.read(eventsProvider(all))), ['ev1', 'ev2']);
  });

  test(
    'signals closer together than the minimum interval are ignored',
    () async {
      final sub = container.listen(eventsProvider(all), (_, _) {});
      addTearDown(sub.close);
      final upcoming = container.listen(upcomingEventsProvider, (_, _) {});
      addTearDown(upcoming.close);
      await container.read(eventsProvider(all).future);
      await container.read(upcomingEventsProvider.future);
      expect(server.listCalls, 2);

      now = now.add(const Duration(seconds: 5));
      container.read(contentRefreshProvider.notifier).bump();
      await pumpEventQueue();
      expect(server.listCalls, 2);

      now = now.add(ContentRefresh.minInterval);
      container.read(contentRefreshProvider.notifier).bump();
      await container.read(eventsProvider(all).future);
      await container.read(upcomingEventsProvider.future);
      expect(server.listCalls, 4);
    },
  );
}
