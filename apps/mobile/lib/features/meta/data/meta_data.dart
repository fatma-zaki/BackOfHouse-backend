import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/data/mock_support.dart';
import '../../../core/l10n/content_language.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../domain/app_version_policy.dart';
import '../domain/taxonomy.dart';

/// Reference data the app needs before any feature: picker lists and the
/// store version policy. Neither needs a session.
abstract interface class MetaDataSource {
  /// In the request language (`Accept-Language`).
  Future<Taxonomy> taxonomy();

  Future<AppVersionPolicy> appVersion(AppPlatform platform);
}

class MetaRemoteDataSource implements MetaDataSource {
  const MetaRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Taxonomy> taxonomy() async => Taxonomy.fromJson(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.taxonomy)),
  );

  @override
  Future<AppVersionPolicy> appVersion(AppPlatform platform) async =>
      AppVersionPolicy.fromJson(
        ApiEnvelope.data(
          await _api.get<dynamic>(
            ApiEndpoints.appVersion,
            queryParameters: {'platform': platform.wireValue},
          ),
        ),
      );
}

class MetaMockDataSource implements MetaDataSource {
  MetaMockDataSource({required this.language, this.latency = Duration.zero});

  final String Function() language;
  final Duration latency;

  static const _cities = [
    (
      'riyadh',
      MockText('Riyadh', 'الرياض'),
      MockText('Riyadh Region', 'منطقة الرياض'),
    ),
    (
      'jeddah',
      MockText('Jeddah', 'جدة'),
      MockText('Makkah Region', 'منطقة مكة المكرمة'),
    ),
    (
      'dammam',
      MockText('Dammam', 'الدمام'),
      MockText('Eastern Province', 'المنطقة الشرقية'),
    ),
    (
      'alula',
      MockText('AlUla', 'العلا'),
      MockText('Madinah Region', 'منطقة المدينة المنورة'),
    ),
  ];

  static const _crafts = [
    ('stage-management', MockText('Stage Management', 'إدارة المسرح')),
    ('lighting', MockText('Lighting', 'الإضاءة')),
    ('sound', MockText('Sound', 'الصوت')),
    ('rigging', MockText('Rigging', 'التعليق والتركيب')),
  ];

  static const _industries = [
    ('concerts', MockText('Concerts', 'الحفلات')),
    ('conferences', MockText('Conferences', 'المؤتمرات')),
    ('exhibitions', MockText('Exhibitions', 'المعارض')),
  ];

  static const _companyTypes = [
    ('EVENT_ORGANIZER', MockText('Event organizer', 'منظم فعاليات')),
    ('SUPPLIER', MockText('Supplier', 'مورد')),
    ('VENUE', MockText('Venue', 'مكان فعاليات')),
    ('PRODUCTION', MockText('Production', 'إنتاج')),
    ('AGENCY', MockText('Agency', 'وكالة')),
    ('SERVICE_PROVIDER', MockText('Service provider', 'مزود خدمة')),
    ('OTHER', MockText('Other', 'أخرى')),
  ];

  static const _opportunityTypes = [
    ('JOB', MockText('Job', 'وظيفة')),
    ('PROJECT', MockText('Project', 'مشروع')),
    ('CO_OP', MockText('Co-op training', 'تدريب تعاوني')),
    ('VOLUNTEERING', MockText('Volunteering', 'تطوع')),
    ('SUPPLIER_REQUEST', MockText('Supplier request', 'طلب مورد')),
  ];

  static const _newsTopics = [
    ('TECHNICAL', MockText('Technical', 'تقني')),
    ('REGULATORY', MockText('Regulatory', 'تنظيمي')),
    ('MARKET', MockText('Market', 'السوق')),
  ];

  @override
  Future<Taxonomy> taxonomy() async {
    await Future<void>.delayed(latency);
    final lang = language();
    List<TaxonomyEntry> entries(List<(String, MockText)> list) => [
      for (final (id, name) in list) TaxonomyEntry(id: id, name: name.of(lang)),
    ];
    return Taxonomy(
      cities: [
        for (final (id, name, region) in _cities)
          City(
            id: id,
            name: name.of(lang),
            region: TaxonomyEntry(id: 'region-$id', name: region.of(lang)),
          ),
      ],
      crafts: entries(_crafts),
      industries: entries(_industries),
      companyTypes: entries(_companyTypes),
      opportunityTypes: entries(_opportunityTypes),
      newsTopics: entries(_newsTopics),
    );
  }

  @override
  Future<AppVersionPolicy> appVersion(AppPlatform platform) async {
    await Future<void>.delayed(latency);
    return const AppVersionPolicy(
      minSupportedVersion: '0.0.0',
      latestVersion: '0.0.0',
      updateUrl: 'https://backofhouse.space',
    );
  }
}

final metaDataSourceProvider = Provider<MetaDataSource>((ref) {
  if (AppConfig.useMockData) {
    return MetaMockDataSource(
      language: () => ref.read(contentLanguageProvider),
      latency: ref.watch(mockLatencyProvider),
    );
  }
  return MetaRemoteDataSource(ref.watch(apiClientProvider));
});
