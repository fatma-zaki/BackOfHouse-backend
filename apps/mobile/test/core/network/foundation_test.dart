import 'package:backofhouse/core/l10n/content_language.dart';
import 'package:backofhouse/core/network/api_client.dart';
import 'package:backofhouse/core/network/api_envelope.dart';
import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/storage/token_storage.dart';
import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/meta/data/meta_data.dart';
import 'package:backofhouse/features/meta/domain/app_version_policy.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_backend.dart';

void main() {
  group('ApiEnvelope', () {
    test('reads a page and its meta', () {
      final page = ApiEnvelope.page({
        'data': [
          {'id': 'a'},
          {'id': 'b'},
        ],
        'meta': {'page': 2, 'page_size': 2, 'has_more': true, 'total': 9},
      }, (json) => json['id'] as String);
      expect(page.items, ['a', 'b']);
      expect(page.page, 2);
      expect(page.hasMore, isTrue);
    });

    test('an empty last page stops paging', () {
      final page = ApiEnvelope.page({
        'data': <Object>[],
        'meta': {'page': 3, 'page_size': 20, 'has_more': false},
      }, (json) => json);
      expect(page.items, isEmpty);
      expect(page.hasMore, isFalse);
    });

    test('a malformed body is an ApiException, not a type error', () {
      expect(() => ApiEnvelope.data({'id': 'x'}), throwsA(isA<ApiException>()));
      expect(
        () => ApiEnvelope.page({'data': <Object>[]}, (json) => json),
        throwsA(isA<ApiException>()),
      );
    });

    test('page query leaves out empty filters', () {
      expect(
        ApiEnvelope.pageQuery(const PageRequest(page: 2), {
          'q': '',
          'city': null,
          'type': 'JOB',
        }),
        {'page': 2, 'page_size': 20, 'type': 'JOB'},
      );
    });
  });

  test('every request carries the content language', () async {
    final backend = FakeBackend.data({'ok': true});
    final container = ProviderContainer(
      overrides: [
        contentLanguageProvider.overrideWithValue('ar'),
        tokenStorageProvider.overrideWithValue(MemoryTokens()),
      ],
    );
    addTearDown(container.dispose);
    container.read(dioProvider).httpClientAdapter = backend;

    await container.read(apiClientProvider).get<dynamic>('/ping');

    expect(backend.last.headers['Accept-Language'], 'ar');
  });

  group('Meta', () {
    test('parses the taxonomy as the contract shapes it', () async {
      final backend = FakeBackend.data({
        'cities': [
          {
            'id': 'c1',
            'name': 'الرياض',
            'region': {'id': 'r1', 'name': 'منطقة الرياض'},
          },
          {'id': 'c2', 'name': 'نيوم', 'region': null},
        ],
        'crafts': [
          {'id': 'k1', 'name': 'الإضاءة'},
        ],
        'industries': <Object>[],
        'company_types': [
          {'id': 'PRODUCTION', 'name': 'إنتاج'},
        ],
        'opportunity_types': [
          {'id': 'JOB', 'name': 'وظيفة'},
        ],
        'news_topics': [
          {'id': 'MARKET', 'name': 'السوق'},
        ],
      });
      final taxonomy = await MetaRemoteDataSource(fakeApiClient(backend))
          .taxonomy();

      expect(backend.last.path, '/meta/taxonomy');
      expect(taxonomy.cities.map((c) => c.name), ['الرياض', 'نيوم']);
      expect(taxonomy.cities.first.region?.name, 'منطقة الرياض');
      expect(taxonomy.cities.last.region, isNull);
      expect(taxonomy.crafts.single.id, 'k1');
      expect(taxonomy.industries, isEmpty);
      expect(taxonomy.companyTypes.single.id, 'PRODUCTION');
      expect(taxonomy.newsTopics.single.id, 'MARKET');
    });

    test('asks for the version policy of the running platform', () async {
      final backend = FakeBackend.data({
        'platform': 'ANDROID',
        'min_supported_version': '1.2.0',
        'latest_version': '1.4.1',
        'update_url': 'https://play.google.com/store/apps/details?id=x',
      });
      final policy = await MetaRemoteDataSource(fakeApiClient(backend))
          .appVersion(AppPlatform.android);

      expect(backend.last.queryParameters, {'platform': 'ANDROID'});
      expect(policy.blocks('1.1.9'), isTrue);
      expect(policy.blocks('1.2.0'), isFalse);
      expect(policy.hasUpdate('1.2.0'), isTrue);
      expect(policy.hasUpdate('1.4.1'), isFalse);
    });

    test('compares versions numerically, ignoring build suffixes', () {
      expect(compareVersions('1.10.0', '1.9.9'), greaterThan(0));
      expect(compareVersions('1.0', '1.0.0'), 0);
      expect(compareVersions('1.0.0+42', '1.0.0'), 0);
      expect(compareVersions('2.0.0-beta', '1.9.0'), greaterThan(0));
      expect(compareVersions('0.9.1', '1.0.0'), lessThan(0));
    });
  });
}
