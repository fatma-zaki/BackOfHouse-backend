import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/constants/app_assets.dart';
import '../../../core/data/mock_support.dart';
import '../../../core/l10n/content_language.dart';
import '../../../core/media/app_image.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/utils/paginated.dart';
import '../domain/professional.dart';

abstract interface class ProfessionalsDataSource {
  Future<Paginated<Professional>> getProfessionals(
    PageRequest request, {
    ProfessionalsQuery query,
  });
}

class ProfessionalsRepositoryImpl implements ProfessionalsRepository {
  const ProfessionalsRepositoryImpl(this._source);

  final ProfessionalsDataSource _source;

  @override
  Future<Paginated<Professional>> getProfessionals(
    PageRequest request, {
    ProfessionalsQuery query = (filter: null, query: ''),
  }) => _source.getProfessionals(request, query: query);
}

class ProfessionalsMockDataSource implements ProfessionalsDataSource {
  ProfessionalsMockDataSource({required this.language, required this.latency});

  final String Function() language;
  final Duration latency;

  Professional _build(_Mock m) {
    final lang = language();
    return Professional(
      id: m.id,
      name: m.name.of(lang),
      role: m.role.of(lang),
      company: m.company.of(lang),
      city: m.city.of(lang),
      yearsExperience: m.years,
      skills: [for (final s in m.skills) s.of(lang)],
      matchScore: m.match,
      availability: m.availability,
      avatar: m.photo == null ? null : AppImage.asset(m.photo!),
      verified: !_meta(m.id).student,
      field: _meta(m.id).field,
      student: _meta(m.id).student,
      highlighted: _meta(m.id).highlighted,
    );
  }

  @override
  Future<Paginated<Professional>> getProfessionals(
    PageRequest request, {
    ProfessionalsQuery query = (filter: null, query: ''),
  }) async {
    await Future<void>.delayed(latency);
    final q = query.query.trim().toLowerCase();
    bool matches(Professional p) =>
        switch (query.filter) {
          null => true,
          ProfessionalFilter.producers =>
            p.field == ProfessionalField.production,
          ProfessionalFilter.designers => p.field == ProfessionalField.design,
          ProfessionalFilter.technical =>
            p.field == ProfessionalField.technical,
          ProfessionalFilter.students => p.student,
        } &&
        (q.isEmpty ||
            [
              p.name,
              p.role,
              p.city,
              ...p.skills,
            ].any((s) => s.toLowerCase().contains(q)));
    final all = [
      for (final m in _mock)
        if (matches(_build(m))) _build(m),
    ]..sort((a, b) => (b.highlighted ? 1 : 0) - (a.highlighted ? 1 : 0));
    return Paginated.slice(all, request);
  }
}

/// The professionals directory over the app API (`GET /professionals`).
class ProfessionalsRemoteDataSource implements ProfessionalsDataSource {
  const ProfessionalsRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Paginated<Professional>> getProfessionals(
    PageRequest request, {
    ProfessionalsQuery query = (filter: null, query: ''),
  }) async => ApiEnvelope.page(
    await _api.get<dynamic>(
      ApiEndpoints.professionals,
      queryParameters: ApiEnvelope.pageQuery(request, {
        'filter': query.filter?.wireValue,
        'q': query.query.trim(),
      }),
    ),
    professionalFromJson,
  );
}

/// `Professional` (contracts/app/openapi.yaml). `connected` is ignored: it is
/// always false, connections are not offered.
Professional professionalFromJson(Map<String, dynamic> json) => Professional(
  id: json['id']?.toString() ?? '',
  name: (json['name'] ?? '') as String,
  role: (json['role'] ?? '') as String,
  company: (json['company'] ?? '') as String,
  city: (json['city'] ?? '') as String,
  yearsExperience: (json['years_experience'] as num?)?.toInt() ?? 0,
  skills: [
    for (final s in (json['skills'] as List?) ?? const [])
      if (s is String) s,
  ],
  matchScore: (json['match_score'] as num?)?.toInt(),
  availability: Availability.fromWire(json['availability'] as String?),
  avatar: AppImage.fromUrl(json['avatar_url'] as String?),
  verified: json['verified'] == true,
  field: ProfessionalField.fromWire(json['field'] as String?),
  student: json['student'] == true,
  highlighted: json['highlighted'] == true,
);

final professionalsDataSourceProvider = Provider<ProfessionalsDataSource>(
  (ref) => AppConfig.useMockData
      ? ProfessionalsMockDataSource(
          language: () => ref.read(contentLanguageProvider),
          latency: ref.watch(mockLatencyProvider),
        )
      : ProfessionalsRemoteDataSource(ref.watch(apiClientProvider)),
);

final professionalsRepositoryProvider = Provider<ProfessionalsRepository>(
  (ref) =>
      ProfessionalsRepositoryImpl(ref.watch(professionalsDataSourceProvider)),
);

typedef _Meta = ({ProfessionalField field, bool student, bool highlighted});

_Meta _meta(String id) => switch (id) {
  'ziyad' => (
    field: ProfessionalField.design,
    student: false,
    highlighted: true,
  ),
  'noura' || 'lama' => (
    field: ProfessionalField.production,
    student: false,
    highlighted: false,
  ),
  'faisal' => (
    field: ProfessionalField.technical,
    student: false,
    highlighted: false,
  ),
  'reem' => (
    field: ProfessionalField.production,
    student: true,
    highlighted: false,
  ),
  _ => (field: ProfessionalField.other, student: false, highlighted: false),
};

class _Mock {
  const _Mock(
    this.id,
    this.name,
    this.role,
    this.company,
    this.city,
    this.years,
    this.skills,
    this.match,
    this.availability, [
    this.photo,
  ]);

  final String id;
  final MockText name;
  final MockText role;
  final MockText company;
  final MockText city;
  final int years;
  final List<MockText> skills;
  final int match;
  final Availability availability;
  final String? photo;
}

const _mock = [
  _Mock(
    'ziyad',
    MockText('Ziyad Al-Ghamdi', 'زياد الغامدي'),
    MockText(
      'Senior Scenographer & Lighting Designer',
      'مصمم مشاهد وإضاءة أول',
    ),
    MockText('Freelance', 'مستقل'),
    MockText('Riyadh', 'الرياض'),
    8,
    [
      MockText('Riyadh Season Alum', 'خبرة موسم الرياض'),
      MockText('GrandMA3 Master', 'خبير GrandMA3'),
    ],
    94,
    Availability.available,
  ),
  _Mock(
    'noura',
    MockText('Noura Al-Harbi', 'نورة الحربي'),
    MockText('Senior Event Producer', 'منتجة فعاليات أولى'),
    MockText('Riyadh Season Mega Projects', 'مشاريع موسم الرياض'),
    MockText('Riyadh', 'الرياض'),
    8,
    [
      MockText('Mega-Event Staging', 'مسارح الفعاليات الكبرى'),
      MockText('Civil Defense Code 104', 'كود الدفاع المدني 104'),
    ],
    91,
    Availability.available,
    AppAssets.headshotDirector,
  ),
  _Mock(
    'faisal',
    MockText('Faisal Al-Qahtani', 'فيصل القحطاني'),
    MockText('Technical Production Lead', 'قائد الإنتاج التقني'),
    MockText('Midan Events', 'ميدان للفعاليات'),
    MockText('Diriyah', 'الدرعية'),
    11,
    [
      MockText('IP65 Rigging Automation', 'أتمتة التعليق IP65'),
      MockText('Truss Telemetry', 'قياس الجمالونات'),
    ],
    88,
    Availability.inProduction,
  ),
  _Mock(
    'lama',
    MockText('Lama Al-Otaibi', 'لمى العتيبي'),
    MockText('Head of Guest Experience', 'رئيسة تجربة الضيوف'),
    MockText('Sela Experience', 'سيلا'),
    MockText('Jeddah', 'جدة'),
    10,
    [
      MockText('Diplomatic Protocol', 'البروتوكول الدبلوماسي'),
      MockText('Crowd Flow Architecture', 'تصميم حركة الحشود'),
    ],
    83,
    Availability.fullyBooked,
  ),
  _Mock(
    'reem',
    MockText('Reem Al-Shehri', 'ريم الشهري'),
    MockText('Student · Event Management', 'طالبة · إدارة الفعاليات'),
    MockText('Princess Nourah University', 'جامعة الأميرة نورة'),
    MockText('Riyadh', 'الرياض'),
    1,
    [
      MockText('Volunteering', 'التطوع'),
      MockText('Social media', 'التواصل الاجتماعي'),
    ],
    70,
    Availability.available,
  ),
];
