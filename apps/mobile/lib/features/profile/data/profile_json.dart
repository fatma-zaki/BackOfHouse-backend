import '../../../core/media/app_image.dart';
import '../../applications/domain/application.dart' show ContactPrivacy;
import '../domain/profile.dart';
import '../domain/profile_status.dart';

/// Mapping between the app API's profile schemas (`contracts/app/openapi.yaml`
/// → `Profile`, `Experience`, `ProfileProject`, `ProfileUpdate`, …) and the
/// domain. Kept in the data layer so the domain stays wire-agnostic.
abstract final class ProfileJson {
  static Profile profile(Map<String, dynamic> json) => Profile(
    name: _string(json['name']),
    headline: _string(json['headline']),
    company: _string(json['company']),
    city: _string(json['city']),
    industry: _string(json['industry']),
    about: _string(json['about']),
    status: ProfileStatus.fromWire(json['profile_status'] as String?),
    avatar: AppImage.fromUrl(json['avatar_url'] as String?),
    verified: json['verified'] == true,
    verificationLevel: _int(json['verification_level']),
    visibilityScore: _int(json['visibility_score']),
    availability: _string(json['availability']),
    yearsExperience: _int(json['years_experience']),
    eventsAttended: _int(json['events_attended']),
    attendancePoints: _int(json['attendance_points']),
    experience: _objects(json['experience']).map(experience).toList(),
    projects: _objects(json['projects']).map(project).toList(),
    skills: [
      for (final s in (json['skills'] as List?) ?? const [])
        if (s is String) s,
    ],
    badges: _objects(json['badges']).map(_badge).toList(),
    interests: {
      for (final i in (json['interests'] as List?) ?? const [])
        ?ProfileInterest.fromWire(i as String?),
    },
    contactPrivacy: _privacy(json['contact_privacy']),
  );

  static Experience experience(Map<String, dynamic> json) => Experience(
    id: json['id']?.toString() ?? '',
    role: _string(json['role']),
    company: _string(json['company']),
    start: DateTime.parse(json['start'] as String),
    end: switch (json['end']) {
      final String end => DateTime.parse(end),
      _ => null,
    },
  );

  static ProfileProject project(Map<String, dynamic> json) => ProfileProject(
    id: json['id']?.toString() ?? '',
    year: _int(json['year']),
    category: _string(json['category']),
    title: _string(json['title']),
    role: _string(json['role']),
    image: AppImage.fromUrl(json['image_url'] as String?),
  );

  /// `ProfileUpdate`: the whole editable set.
  static Map<String, Object?> update(ProfileDraft draft) => {
    'name': draft.name.trim(),
    'headline': draft.headline.trim(),
    'city': draft.city.trim(),
    'about': draft.about.trim(),
    'profile_status': draft.status.wireValue,
    'interests': [for (final i in draft.interests) i.wireValue],
    'contact_privacy': {
      'share_email': draft.contactPrivacy.shareEmail,
      'share_phone': draft.contactPrivacy.sharePhone,
    },
  };

  static Map<String, Object?> experienceInput(ExperienceInput input) => {
    'role': input.role.trim(),
    'company': input.company.trim(),
    'start': date(input.start),
    'end': input.end == null ? null : date(input.end!),
  };

  static Map<String, Object?> projectInput(ProfileProjectInput input) => {
    'year': input.year,
    'category': input.category.trim(),
    'title': input.title.trim(),
    'role': input.role.trim(),
  };

  /// `YYYY-MM-DD`, the contract's `format: date`.
  static String date(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-'
      '${d.month.toString().padLeft(2, '0')}-'
      '${d.day.toString().padLeft(2, '0')}';

  static ProfileBadge _badge(Map<String, dynamic> json) => ProfileBadge(
    title: _string(json['title']),
    issuer: _string(json['issuer']),
    premium: json['premium'] == true,
  );

  static ContactPrivacy _privacy(Object? json) => json is Map
      ? ContactPrivacy(
          shareEmail: json['share_email'] == true,
          sharePhone: json['share_phone'] == true,
        )
      : const ContactPrivacy();

  static Iterable<Map<String, dynamic>> _objects(Object? list) =>
      list is List ? list.whereType<Map<String, dynamic>>() : const [];

  static String _string(Object? value) => value is String ? value : '';

  static int _int(Object? value) => value is num ? value.toInt() : 0;
}
