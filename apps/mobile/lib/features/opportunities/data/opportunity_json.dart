import '../../companies/domain/company.dart';
import '../../companies/domain/company_type.dart';
import '../domain/opportunity.dart';

/// Mapping between the app API's opportunity schemas
/// (`contracts/app/openapi.yaml` → `Opportunity`, `OpportunityInput`,
/// `OpportunityRevision`) and the domain.
abstract final class OpportunityJson {
  static Opportunity opportunity(Map<String, dynamic> json) => Opportunity(
    id: json['id']?.toString() ?? '',
    type: OpportunityType.fromWire(json['type'] as String?),
    status: OpportunityStatus.fromWire(json['status'] as String?),
    title: _string(json['title']),
    company: CompanySummary.fromJson(
      (json['company'] as Map?)?.cast<String, dynamic>() ?? const {},
    ),
    city: _string(json['city']),
    summary: _string(json['summary']),
    postedAt: _dateTime(json['posted_at']) ?? DateTime.now(),
    closesAt: _dateTime(json['closes_at']),
    workSetup: WorkSetup.fromWire(json['work_setup'] as String?),
    applicants: _int(json['applicants']),
    employment: EmploymentType.fromWire(json['employment_type'] as String?),
    compensation: _optional(json['compensation']),
    duration: _optional(json['duration']),
    description: _string(json['description']),
    responsibilities: _strings(json['responsibilities']),
    requirements: _strings(json['requirements']),
    skills: _strings(json['skills']),
    // Backend-computed; never filled in by the app.
    matchScore: (json['match_score'] as num?)?.toInt(),
    matchReasons: _strings(json['match_reasons']),
    supplierTypes: _supplierTypes(json['supplier_types']),
    reviewerNote: _optional(json['reviewer_note']),
    revision: switch (json['revision']) {
      final Map<String, dynamic> r => OpportunityRevision(
        status: OpportunityStatus.fromWire(r['status'] as String?),
        draft: draft(
          (r['draft'] as Map?)?.cast<String, dynamic>() ?? const {},
        ),
        reviewerNote: _optional(r['reviewer_note']),
      ),
      _ => null,
    },
  );

  /// An `OpportunityInput` read back, e.g. a pending revision.
  static OpportunityDraft draft(Map<String, dynamic> json) => OpportunityDraft(
    type: OpportunityType.fromWire(json['type'] as String?),
    title: _string(json['title']),
    city: _string(json['city']),
    summary: _string(json['summary']),
    description: _string(json['description']),
    employment: EmploymentType.fromWire(json['employment_type'] as String?),
    compensation: _string(json['compensation']),
    duration: _string(json['duration']),
    responsibilities: _strings(json['responsibilities']),
    requirements: _strings(json['requirements']),
    skills: _strings(json['skills']),
    supplierTypes: _supplierTypes(json['supplier_types']),
    closesAt: _dateTime(json['closes_at']),
    workSetup: WorkSetup.fromWire(json['work_setup'] as String?),
  );

  /// `OpportunityInput`. Fields that do not apply to the type are sent
  /// empty so a type's leftovers never reach the listing.
  static Map<String, Object?> input(OpportunityDraft d) {
    final isJob = d.type == OpportunityType.job;
    final isSupplierRequest = d.type == OpportunityType.supplierRequest;
    return {
      'type': d.type.wireValue,
      'title': d.title.trim(),
      'city': d.city.trim(),
      'summary': d.summary.trim(),
      'description': d.description.trim(),
      'employment_type': isJob ? d.employment?.wireValue : null,
      'compensation': d.compensation.trim(),
      'duration': d.duration.trim(),
      'responsibilities': _clean(d.responsibilities),
      'requirements': _clean(d.requirements),
      'skills': _clean(d.skills),
      'supplier_types': isSupplierRequest
          ? [for (final t in d.supplierTypes) t.wireValue]
          : const <String>[],
      'closes_at': d.closesAt?.toUtc().toIso8601String(),
      'work_setup': isSupplierRequest ? null : d.workSetup?.wireValue,
    };
  }

  static List<CompanyType> _supplierTypes(Object? list) => [
    for (final t in _strings(list)) CompanyType.fromWire(t),
  ];

  static DateTime? _dateTime(Object? value) =>
      value is String ? DateTime.tryParse(value)?.toLocal() : null;

  static List<String> _clean(List<String> items) => [
    for (final i in items)
      if (i.trim().isNotEmpty) i.trim(),
  ];

  static String _string(Object? value) => value is String ? value : '';

  static String? _optional(Object? value) =>
      value is String && value.trim().isNotEmpty ? value : null;

  static int _int(Object? value) => value is num ? value.toInt() : 0;

  static List<String> _strings(Object? list) => [
    if (list is List)
      for (final s in list)
        if (s is String) s,
  ];
}
