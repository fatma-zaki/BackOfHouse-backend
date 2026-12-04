import '../../../core/media/app_image.dart';
import '../domain/company.dart';
import '../domain/company_capability.dart';
import '../domain/company_project.dart';
import '../domain/company_type.dart';

/// Mapping from the app API's company schemas (`contracts/app/openapi.yaml`
/// → `Company`, `CompanyProject`) to the domain. Shared by the public
/// directory and the company's own workspace.
abstract final class CompanyJson {
  static Company company(Map<String, dynamic> json) {
    final type = CompanyType.fromWire(json['company_type'] as String?);
    final capabilities = json['capabilities'];
    return Company(
      id: json['id']?.toString() ?? '',
      name: _string(json['name']),
      type: type,
      specialization: _string(json['specialization']),
      city: _string(json['city']),
      description: _string(json['description']),
      services: _strings(json['services']),
      industries: _strings(json['industries']),
      contactEmail: _optional(json['contact_email']),
      contactPhone: _optional(json['contact_phone']),
      website: _optional(json['website']),
      openOpportunities: _int(json['open_opportunities']),
      completedProjects: _int(json['completed_projects']),
      verified: json['is_verified'] == true,
      capabilities: capabilities is List
          ? {
              for (final c in capabilities)
                ?CompanyCapability.fromWire(c as String?),
            }
          : CompanyCapability.defaultsFor(type),
      followed: json['followed'] == true,
      followers: _int(json['followers']),
    );
  }

  static CompanyProject project(Map<String, dynamic> json) => CompanyProject(
    id: json['id']?.toString() ?? '',
    companyId: json['company_id']?.toString() ?? '',
    title: _string(json['title']),
    description: _string(json['description']),
    location: _string(json['location']),
    category: _string(json['category']),
    startedAt: DateTime.parse(json['started_at'] as String),
    endedAt: switch (json['ended_at']) {
      final String end => DateTime.parse(end),
      _ => null,
    },
    services: _strings(json['services']),
    images: [
      for (final url in _strings(json['image_urls'])) ?AppImage.fromUrl(url),
    ],
    clientName: _optional(json['client_name']),
  );

  static String _string(Object? value) => value is String ? value : '';

  /// Null or empty means "not given".
  static String? _optional(Object? value) =>
      value is String && value.trim().isNotEmpty ? value : null;

  static int _int(Object? value) => value is num ? value.toInt() : 0;

  static List<String> _strings(Object? list) => [
    if (list is List)
      for (final s in list)
        if (s is String) s,
  ];
}
