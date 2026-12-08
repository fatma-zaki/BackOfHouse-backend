import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/events/data/events_data.dart';
import 'package:backofhouse/features/events/domain/event.dart';
import 'package:backofhouse/features/rewards/data/rewards_remote_data_source.dart';
import 'package:backofhouse/features/rewards/domain/rewards_models.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

Map<String, Object?> _event({bool registered = false}) => {
  'id': 'ev1',
  'title': 'Tech & Innovation in Events',
  'type': 'FESTIVAL',
  'starts_at': '2027-01-10T06:00:00Z',
  'ends_at': '2027-01-11T15:00:00Z',
  'city': 'Riyadh',
  'venue': 'Boulevard',
  'organizer': 'Midan Events',
  'organizer_verified': true,
  'description': 'Two days.',
  'topics': ['Tech'],
  'attendees': 120,
  'image_url': null,
  'is_registered': registered,
  'pass_code': registered ? 'BOH-PASS1' : null,
  'accredited': true,
  'flagship': false,
  'points_reward': 30,
  'network_peers': 2,
  'match_score': null,
  'speakers': [
    {
      'name': 'Sara',
      'role': 'Producer',
      'organization': 'Sela',
      'photo_url': null,
      'host': true,
    },
  ],
  'agenda': [
    {
      'day': 2,
      'starts_at': '2027-01-11T07:00:00Z',
      'ends_at': '2027-01-11T08:00:00Z',
      'title': 'Keynote',
      'description': 'Opening.',
      'format': null,
      'keynote': true,
    },
  ],
};

const _reward = {
  'id': 'rw1',
  'category': 'CAREER',
  'kind': 'HIGHLIGHT',
  'title': 'Profile Highlight',
  'description': 'Stand out for 30 days.',
  'cost': 500,
  'benefits': ['Shown first in search'],
  'steps': ['Turn it on from your profile'],
  'note': '',
  'image_url': null,
  'available': true,
  'required_level': 2,
};

RewardsRemoteDataSource _points(FakeBackend backend) =>
    RewardsRemoteDataSource(fakeApiClient(backend));

void main() {
  group('Events', () {
    test('lists a page with type and query, mapping the event', () async {
      final backend = FakeBackend(
        (_) => (
          status: 200,
          body: {
            'data': [_event()],
            'meta': {'page': 1, 'page_size': 20, 'has_more': false},
          },
        ),
      );
      final page = await EventsRemoteDataSource(fakeApiClient(backend))
          .getEvents((
            type: EventType.festival,
            query: ' tech ',
          ), const PageRequest());

      expect(backend.last.path, '/events');
      expect(backend.last.queryParameters, {
        'page': 1,
        'page_size': 20,
        'type': 'FESTIVAL',
        'q': 'tech',
      });
      final e = page.items.single;
      expect(e.type, EventType.festival);
      expect(e.matchScore, isNull, reason: 'the app never invents a score');
      expect(e.pointsReward, 30);
      expect(e.passCode, isNull);
      expect(e.speakers.single.host, isTrue);
      expect(e.agenda.single.day, 2);
      expect(e.agenda.single.format, isNull);
      expect(e.startsAt.isUtc, isFalse);
      expect(e.durationDays, 2);
    });

    test('register and cancel use PUT and DELETE', () async {
      final backend = FakeBackend(
        (o) => (
          status: 200,
          body: {'data': _event(registered: o.method == 'PUT')},
        ),
      );
      final source = EventsRemoteDataSource(fakeApiClient(backend));

      final registered = await source.setRegistration('ev1', registered: true);
      expect(backend.last.method, 'PUT');
      expect(backend.last.path, '/events/ev1/registration');
      expect(registered.passCode, 'BOH-PASS1');

      final cancelled = await source.setRegistration('ev1', registered: false);
      expect(backend.last.method, 'DELETE');
      expect(cancelled.isRegistered, isFalse);
    });

    test('a full event maps to its own message', () async {
      final backend = FakeBackend(
        (_) => (status: 409, body: {'code': 'EVENT_FULL', 'message': 'x'}),
      );
      await expectLater(
        EventsRemoteDataSource(fakeApiClient(backend))
            .setRegistration('ev1', registered: true),
        throwsA(
          isA<ApiException>().having(
            (e) => e.type,
            'type',
            ApiErrorType.eventFull,
          ),
        ),
      );
    });

    test('unknown types fall back instead of failing', () {
      expect(EventType.fromWire('MEETUP'), EventType.meetup);
      expect(EventType.fromWire('SOMETHING_NEW'), EventType.conference);
    });
  });

  group('Points', () {
    test('summary maps the numbered level', () async {
      final backend = FakeBackend.data({
        'balance': 620,
        'earned_this_month': 45,
        'level': 3,
        'level_target': 1500,
        'next_benefit_at': 800,
        'total_earned': 900,
        'total_spent': 280,
      });
      final s = await _points(backend).getSummary();

      expect(backend.last.path, '/me/points');
      expect(s.level, MemberLevel.contributor);
      expect(s.pointsToNextLevel, 880);
      expect(s.totalSpent, 280);
    });

    test('history pages with the filter and reads adjustments', () async {
      final backend = FakeBackend(
        (_) => (
          status: 200,
          body: {
            'data': [
              {
                'id': 't1',
                'activity': 'ADJUSTMENT',
                'detail': 'Correction',
                'date': '2026-12-01T10:00:00Z',
                'points': -20,
              },
              {
                'id': 't2',
                'activity': 'ATTENDANCE_VERIFIED',
                'detail': 'Tech & Innovation in Events',
                'date': '2026-11-20T10:00:00Z',
                'points': 30,
              },
            ],
            'meta': {'page': 1, 'page_size': 20, 'has_more': true},
          },
        ),
      );
      final page = await _points(backend)
          .getTransactions(PointsFilter.redeemed, const PageRequest());

      expect(backend.last.path, '/me/points/transactions');
      expect(backend.last.queryParameters['filter'], 'REDEEMED');
      expect(page.hasMore, isTrue);
      expect(page.items.first.activity, PointsActivity.adjustment);
      expect(page.items.first.isEarned, isFalse);
      expect(page.items.last.activity, PointsActivity.attendanceVerified);
    });

    test('catalog with category and search, and one reward', () async {
      final backend = FakeBackend(
        (o) => o.path == '/rewards'
            ? (
                status: 200,
                body: {
                  'data': [_reward],
                },
              )
            : (status: 200, body: {'data': _reward}),
      );
      final source = _points(backend);

      final list = await source.getRewards(
        category: RewardCategory.career,
        query: ' highlight ',
      );
      expect(backend.last.queryParameters, {
        'category': 'CAREER',
        'q': 'highlight',
      });
      final r = list.single;
      expect(r.kind, RewardKind.highlight);
      expect(r.category, RewardCategory.career);
      expect(r.requiredLevel, 2);
      expect(r.available, isTrue);
      expect(r.steps, ['Turn it on from your profile']);

      await source.getRewards();
      expect(backend.last.queryParameters, isEmpty);
      expect((await source.getReward('rw1')).id, 'rw1');
      expect(backend.last.path, '/rewards/rw1');
    });

    test('redeem returns the code and the new balance', () async {
      final backend = FakeBackend(
        (_) => (
          status: 201,
          body: {
            'data': {
              'reward': _reward,
              'code': 'BOH-7K2Q-94XM',
              'remaining_balance': 1100,
              'valid_until': null,
            },
          },
        ),
      );
      final redemption = await _points(backend).redeem('rw1');

      expect(backend.last.method, 'POST');
      expect(backend.last.path, '/rewards/rw1/redeem');
      expect(redemption.code, 'BOH-7K2Q-94XM');
      expect(redemption.remainingBalance, 1100);
      expect(redemption.reward.title, 'Profile Highlight');
    });

    test('each redeem refusal maps to its own message', () async {
      Future<ApiErrorType> fail(String code) async {
        final backend = FakeBackend(
          (_) => (status: 409, body: {'code': code, 'message': code}),
        );
        try {
          await _points(backend).redeem('rw1');
        } on ApiException catch (e) {
          return e.type;
        }
        throw StateError('expected a failure');
      }

      expect(await fail('REWARD_UNAVAILABLE'), ApiErrorType.rewardUnavailable);
      expect(await fail('LEVEL_TOO_LOW'), ApiErrorType.levelTooLow);
      expect(await fail('OUT_OF_STOCK'), ApiErrorType.outOfStock);
      expect(
        await fail('INSUFFICIENT_POINTS'),
        ApiErrorType.insufficientPoints,
      );
    });
  });
}
