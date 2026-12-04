import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/constants/app_assets.dart';
import '../../../core/data/mock_support.dart';
import '../../../core/l10n/content_language.dart';
import '../../../core/media/app_image.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/domain/app_user.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../../meta/presentation/meta_providers.dart';
import '../domain/profile.dart';
import '../domain/profile_status.dart';
import 'profile_json.dart';

/// Profile transport. Implemented by the API client and by the mock; the
/// repository adds nothing yet, so it delegates.
abstract interface class ProfileDataSource implements ProfileRepository {}

class ProfileRepositoryImpl implements ProfileRepository {
  const ProfileRepositoryImpl(this._source);

  final ProfileDataSource _source;

  @override
  Future<Profile> getMyProfile() => _source.getMyProfile();

  @override
  Future<Profile> updateProfile(ProfileDraft draft) =>
      _source.updateProfile(draft);

  @override
  Future<Experience> addExperience(ExperienceInput input) =>
      _source.addExperience(input);

  @override
  Future<Experience> updateExperience(String id, ExperienceInput input) =>
      _source.updateExperience(id, input);

  @override
  Future<void> deleteExperience(String id) => _source.deleteExperience(id);

  @override
  Future<ProfileProject> addProject(ProfileProjectInput input) =>
      _source.addProject(input);

  @override
  Future<ProfileProject> updateProject(String id, ProfileProjectInput input) =>
      _source.updateProject(id, input);

  @override
  Future<void> deleteProject(String id) => _source.deleteProject(id);

  @override
  Future<Profile> setSkills(List<String> craftIds) =>
      _source.setSkills(craftIds);
}

/// The individual's profile over the app API (`/me/profile`, `/me/experience`,
/// `/me/projects`, `/me/skills`).
class ProfileRemoteDataSource implements ProfileDataSource {
  const ProfileRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Profile> getMyProfile() async => ProfileJson.profile(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.myProfile)),
  );

  @override
  Future<Profile> updateProfile(ProfileDraft draft) async =>
      ProfileJson.profile(
        ApiEnvelope.data(
          await _api.patch<dynamic>(
            ApiEndpoints.myProfile,
            data: ProfileJson.update(draft),
          ),
        ),
      );

  @override
  Future<Experience> addExperience(ExperienceInput input) async =>
      ProfileJson.experience(
        ApiEnvelope.data(
          await _api.post<dynamic>(
            ApiEndpoints.myExperience,
            data: ProfileJson.experienceInput(input),
          ),
        ),
      );

  @override
  Future<Experience> updateExperience(String id, ExperienceInput input) async =>
      ProfileJson.experience(
        ApiEnvelope.data(
          await _api.patch<dynamic>(
            ApiEndpoints.myExperienceItem(id),
            data: ProfileJson.experienceInput(input),
          ),
        ),
      );

  @override
  Future<void> deleteExperience(String id) =>
      _api.delete<dynamic>(ApiEndpoints.myExperienceItem(id));

  @override
  Future<ProfileProject> addProject(ProfileProjectInput input) async =>
      ProfileJson.project(
        ApiEnvelope.data(
          await _api.post<dynamic>(
            ApiEndpoints.myProjects,
            data: ProfileJson.projectInput(input),
          ),
        ),
      );

  @override
  Future<ProfileProject> updateProject(
    String id,
    ProfileProjectInput input,
  ) async => ProfileJson.project(
    ApiEnvelope.data(
      await _api.patch<dynamic>(
        ApiEndpoints.myProject(id),
        data: ProfileJson.projectInput(input),
      ),
    ),
  );

  @override
  Future<void> deleteProject(String id) =>
      _api.delete<dynamic>(ApiEndpoints.myProject(id));

  @override
  Future<Profile> setSkills(List<String> craftIds) async => ProfileJson.profile(
    ApiEnvelope.data(
      await _api.put<dynamic>(
        ApiEndpoints.mySkills,
        data: {'skill_ids': craftIds},
      ),
    ),
  );
}

/// Profile edits made this session. Outlives the mock data source, which is
/// rebuilt whenever the signed-in user changes (saving changes it).
class ProfileEditsStore {
  ProfileDraft? draft;

  /// `null` until the member first edits that section.
  List<Experience>? experience;
  List<ProfileProject>? projects;
  List<String>? skills;
  int _nextId = 1;

  String nextId(String prefix) => '$prefix-local-${_nextId++}';
}

final profileEditsStoreProvider = Provider<ProfileEditsStore>(
  (ref) => ProfileEditsStore(),
);

/// Builds the signed-in member's profile around their real name and
/// headline, filling the rest with sample content.
class ProfileMockDataSource implements ProfileDataSource {
  ProfileMockDataSource({
    required this.user,
    required this.language,
    required this.latency,
    required this.edits,
    this.craftNames,
  });

  final AppUser? user;

  /// Resolves `crafts` ids to names for [setSkills]; ids show as-is without it.
  final Future<Map<String, String>> Function()? craftNames;
  final ProfileEditsStore edits;
  final String Function() language;
  final Duration latency;

  @override
  Future<Profile> updateProfile(ProfileDraft draft) async {
    await Future<void>.delayed(latency);
    if (draft.validate().isNotEmpty) {
      throw const ApiException(type: ApiErrorType.validation, statusCode: 422);
    }
    edits.draft = draft;
    return _withEdits(await _base());
  }

  @override
  Future<Profile> getMyProfile() async {
    await Future<void>.delayed(latency);
    return _withEdits(await _base());
  }

  @override
  Future<Experience> addExperience(ExperienceInput input) async {
    final list = await _experience();
    final entry = _experienceOf(edits.nextId('exp'), input);
    edits.experience = _sortExperience([...list, entry]);
    return entry;
  }

  @override
  Future<Experience> updateExperience(String id, ExperienceInput input) async {
    final list = await _experience();
    if (!list.any((e) => e.id == id)) throw _notFound;
    final entry = _experienceOf(id, input);
    edits.experience = _sortExperience([
      for (final e in list) e.id == id ? entry : e,
    ]);
    return entry;
  }

  @override
  Future<void> deleteExperience(String id) async {
    final list = await _experience();
    if (!list.any((e) => e.id == id)) throw _notFound;
    edits.experience = [...list.where((e) => e.id != id)];
  }

  @override
  Future<ProfileProject> addProject(ProfileProjectInput input) async {
    final list = await _projects();
    final project = _projectOf(edits.nextId('project'), input);
    edits.projects = _sortProjects([...list, project]);
    return project;
  }

  @override
  Future<ProfileProject> updateProject(
    String id,
    ProfileProjectInput input,
  ) async {
    final list = await _projects();
    final i = list.indexWhere((p) => p.id == id);
    if (i < 0) throw _notFound;
    // Editing keeps the image; images arrive with uploads.
    final project = _projectOf(id, input, image: list[i].image);
    edits.projects = _sortProjects([
      for (final p in list) p.id == id ? project : p,
    ]);
    return project;
  }

  @override
  Future<void> deleteProject(String id) async {
    final list = await _projects();
    if (!list.any((p) => p.id == id)) throw _notFound;
    edits.projects = [...list.where((p) => p.id != id)];
  }

  @override
  Future<Profile> setSkills(List<String> craftIds) async {
    final names = await craftNames?.call() ?? const {};
    edits.skills = [for (final id in craftIds) names[id] ?? id];
    return getMyProfile();
  }

  static const _notFound = ApiException(
    type: ApiErrorType.notFound,
    statusCode: 404,
  );

  Future<List<Experience>> _experience() async {
    await Future<void>.delayed(latency);
    return edits.experience ?? (await _base()).experience;
  }

  Future<List<ProfileProject>> _projects() async {
    await Future<void>.delayed(latency);
    return edits.projects ?? (await _base()).projects;
  }

  static Experience _experienceOf(String id, ExperienceInput input) =>
      Experience(
        id: id,
        role: input.role.trim(),
        company: input.company.trim(),
        start: input.start,
        end: input.end,
      );

  static ProfileProject _projectOf(
    String id,
    ProfileProjectInput input, {
    AppImage? image,
  }) => ProfileProject(
    id: id,
    year: input.year,
    category: input.category.trim(),
    title: input.title.trim(),
    role: input.role.trim(),
    image: image,
  );

  /// Current roles first, then newest start first — as the API orders them.
  static List<Experience> _sortExperience(List<Experience> list) =>
      list..sort((a, b) {
        if (a.isCurrent != b.isCurrent) return a.isCurrent ? -1 : 1;
        return b.start.compareTo(a.start);
      });

  /// Newest year first — as the API orders them.
  static List<ProfileProject> _sortProjects(List<ProfileProject> list) =>
      list..sort((a, b) => b.year.compareTo(a.year));

  Profile _withEdits(Profile p) {
    final d = edits.draft;
    return Profile(
      name: d?.name.trim() ?? p.name,
      headline: d?.headline.trim() ?? p.headline,
      company: p.company,
      city: d?.city.trim() ?? p.city,
      industry: p.industry,
      about: d?.about.trim() ?? p.about,
      experience: edits.experience ?? p.experience,
      skills: edits.skills ?? p.skills,
      visibilityScore: p.visibilityScore,
      verificationLevel: p.verificationLevel,
      availability: p.availability,
      projects: edits.projects ?? p.projects,
      badges: p.badges,
      yearsExperience: p.yearsExperience,
      attendancePoints: p.attendancePoints,
      eventsAttended: p.eventsAttended,
      status: d?.status ?? p.status,
      avatar: p.avatar,
      verified: p.verified,
      interests: d?.interests ?? p.interests,
      contactPrivacy: d?.contactPrivacy ?? p.contactPrivacy,
    );
  }

  Future<Profile> _base() async {
    final lang = language();
    String t(String en, String ar) => MockText(en, ar).of(lang);

    return Profile(
      name: user?.fullName ?? 'Fatma Zaki',
      headline:
          user?.headline ??
          t(
            'Lead Event Director & Production Specialist',
            'مديرة فعاليات رئيسية وأخصائية إنتاج',
          ),
      company: t('Riyadh Season Mega Projects', 'مشاريع موسم الرياض'),
      city: t('Riyadh, Saudi Arabia', 'الرياض، السعودية'),
      industry: t('Saudi Events Industry', 'قطاع الفعاليات السعودي'),
      about: t(
        '10+ years directing large-scale corporate summits, cultural festivals, and governmental ceremonies across the GCC with an emphasis on production safety and bespoke guest journeys.',
        'أكثر من 10 سنوات في إدارة القمم المؤسسية الكبرى والمهرجانات الثقافية والمراسم الحكومية في دول الخليج، مع تركيز على سلامة الإنتاج وتجارب الضيوف المصممة بعناية.',
      ),
      experience: [
        Experience(
          id: 'exp-riyadh-season',
          role: t('Executive Event Director', 'مديرة فعاليات تنفيذية'),
          company: t('Riyadh Season Mega Projects', 'مشاريع موسم الرياض'),
          start: DateTime(2022, 3),
        ),
        Experience(
          id: 'exp-al-alamia',
          role: t('Senior Operations Manager', 'مديرة عمليات أولى'),
          company: t('Al-Alamia Events', 'العالمية للفعاليات'),
          start: DateTime(2018),
          end: DateTime(2022, 2),
        ),
      ],
      skills: [
        t('Festival Operations', 'عمليات المهرجانات'),
        t('Technical Production', 'الإنتاج التقني'),
        t('Crisis Management', 'إدارة الأزمات'),
        t('VIP & Diplomatic Protocol', 'بروتوكول كبار الشخصيات'),
        t('Vendor Procurement', 'مشتريات الموردين'),
        t('Stage Management', 'إدارة المسرح'),
      ],
      verified: true,
      avatar: const AppImage.asset(AppAssets.headshotDirector),
      visibilityScore: 82,
      yearsExperience: 10,
      attendancePoints: 45,
      eventsAttended: 3,
      verificationLevel: 2,
      status: user?.profileStatus ?? ProfileStatus.professional,
      availability: t(
        'Available for Q3/Q4 cultural projects',
        'متاحة لمشاريع ثقافية في الربعين الثالث والرابع',
      ),
      projects: [
        ProfileProject(
          id: 'project-noor-riyadh',
          year: 2024,
          category: t('Lighting & Staging', 'الإضاءة والمسارح'),
          title: t('Noor Riyadh 2024 Pavilion', 'جناح نور الرياض 2024'),
          role: t(
            'Lead Producer · 120k attendees',
            'منتجة رئيسية · 120 ألف زائر',
          ),
          image: const AppImage.asset(AppAssets.festivalStage),
        ),
        ProfileProject(
          id: 'project-world-defense-show',
          year: 2024,
          category: t('Gala Operations', 'عمليات الحفلات'),
          title: t('World Defense Show Opening', 'افتتاح معرض الدفاع العالمي'),
          role: t('Technical lead · Live broadcast', 'قائدة تقنية · بث مباشر'),
          image: const AppImage.asset(AppAssets.auditorium),
        ),
      ],
      badges: [
        ProfileBadge(
          title: t('Certified Event Director', 'مديرة فعاليات معتمدة'),
          issuer: t('General Entertainment Authority', 'الهيئة العامة للترفيه'),
          premium: true,
        ),
        ProfileBadge(
          title: t('Master Producer 2024', 'منتجة متميزة 2024'),
          issuer: t('Saudi Production Guild', 'رابطة الإنتاج السعودية'),
          premium: true,
        ),
        ProfileBadge(
          title: t('Community Speaker', 'متحدثة في المجتمع'),
          issuer: t('Middle East Event Summit', 'قمة فعاليات الشرق الأوسط'),
        ),
      ],
    );
  }
}

final profileDataSourceProvider = Provider<ProfileDataSource>((ref) {
  if (!AppConfig.useMockData) {
    return ProfileRemoteDataSource(ref.watch(apiClientProvider));
  }
  return ProfileMockDataSource(
    user: ref.watch(authControllerProvider.select((s) => s.value)),
    language: () => ref.read(contentLanguageProvider),
    latency: ref.watch(mockLatencyProvider),
    edits: ref.watch(profileEditsStoreProvider),
    craftNames: () async => {
      for (final craft in (await ref.read(taxonomyProvider.future)).crafts)
        craft.id: craft.name,
    },
  );
});

final profileRepositoryProvider = Provider<ProfileRepository>(
  (ref) => ProfileRepositoryImpl(ref.watch(profileDataSourceProvider)),
);

final myProfileProvider = FutureProvider<Profile>((ref) {
  ref.watch(contentLanguageProvider);
  // Another account signing in must never see the previous one's profile.
  ref.watch(authControllerProvider.select((s) => s.value?.id));
  return ref.watch(profileRepositoryProvider).getMyProfile();
});
