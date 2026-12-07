import '../../../core/media/app_image.dart';
import '../../companies/domain/company.dart';
import '../../opportunities/domain/opportunity.dart';
import '../../profile/data/profile_json.dart';
import '../../profile/domain/profile.dart';
import '../../profile/domain/profile_status.dart';
import '../domain/application.dart';

/// Mapping between the app API's application schemas
/// (`contracts/app/openapi.yaml` → `Application`, `ApplicationCreate`,
/// `ApplicantView`, `ApplicantSnapshot`) and the domain.
abstract final class ApplicationJson {
  static Application application(Map<String, dynamic> json) => Application(
    id: json['id']?.toString() ?? '',
    reference: _string(json['reference']),
    opportunityId: json['opportunity_id']?.toString() ?? '',
    opportunityTitle: _string(json['opportunity_title']),
    opportunityType: OpportunityType.fromWire(
      json['opportunity_type'] as String?,
    ),
    company: CompanySummary.fromJson(_map(json['company'])),
    city: _string(json['city']),
    status: ApplicationStatus.fromWire(json['status'] as String?),
    submittedAt: _dateTime(json['submitted_at']),
    updatedAt: _dateTime(json['updated_at']),
    applicant: snapshot(_map(json['applicant'])),
    employment: EmploymentType.fromWire(json['employment_type'] as String?),
    compensation: _optional(json['compensation']),
    statement: _optional(json['message']),
    experience: _experience(json['experience']),
    projects: _projects(json['projects']),
  );

  static ApplicantView applicantView(Map<String, dynamic> json) =>
      ApplicantView(
        applicationId: json['application_id']?.toString() ?? '',
        reference: _string(json['reference']),
        opportunityId: json['opportunity_id']?.toString() ?? '',
        opportunityTitle: _string(json['opportunity_title']),
        status: ApplicationStatus.fromWire(json['status'] as String?),
        submittedAt: _dateTime(json['submitted_at']),
        updatedAt: _dateTime(json['updated_at']),
        applicant: snapshot(_map(json['applicant'])),
        experience: _experience(json['experience']),
        projects: _projects(json['projects']),
        statement: _optional(json['message']),
        // Redacted by the server; whatever it sends is what may be shown.
        contact: switch (json['contact']) {
          final Map<String, dynamic> c => _contact(c),
          _ => null,
        },
      );

  static ApplicantSnapshot snapshot(Map<String, dynamic> json) =>
      ApplicantSnapshot(
        name: _string(json['name']),
        headline: _string(json['headline']),
        profileStatus: ProfileStatus.fromWire(
          json['profile_status'] as String?,
        ),
        verificationLevel: (json['verification_level'] as num?)?.toInt() ?? 0,
        verified: json['verified'] == true,
        city: _string(json['city']),
        skills: [
          for (final s in (json['skills'] as List?) ?? const [])
            if (s is String) s,
        ],
        avatar: AppImage.fromUrl(json['avatar_url'] as String?),
      );

  /// `ApplicationCreate`. A blank message is sent as null.
  static Map<String, Object?> create(ApplicationDraft d) => {
    'opportunity_id': d.opportunityId,
    'experience_ids': d.experienceIds,
    'project_ids': d.projectIds,
    'message': (d.statement?.trim().isEmpty ?? true)
        ? null
        : d.statement!.trim(),
  };

  static ApplicantContact? _contact(Map<String, dynamic> json) {
    final contact = ApplicantContact(
      email: _optional(json['email']),
      phone: _optional(json['phone']),
    );
    return contact.isEmpty ? null : contact;
  }

  static List<Experience> _experience(Object? list) => [
    if (list is List)
      for (final e in list.whereType<Map<String, dynamic>>())
        ProfileJson.experience(e),
  ];

  static List<ProfileProject> _projects(Object? list) => [
    if (list is List)
      for (final p in list.whereType<Map<String, dynamic>>())
        ProfileJson.project(p),
  ];

  static Map<String, dynamic> _map(Object? value) =>
      value is Map ? value.cast<String, dynamic>() : const {};

  static DateTime _dateTime(Object? value) =>
      (value is String ? DateTime.tryParse(value)?.toLocal() : null) ??
      DateTime.now();

  static String _string(Object? value) => value is String ? value : '';

  static String? _optional(Object? value) =>
      value is String && value.trim().isNotEmpty ? value : null;
}
