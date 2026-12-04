import 'package:flutter/foundation.dart';

import '../../../core/media/app_image.dart';
import '../../../core/utils/paginated.dart';

enum Availability {
  available('AVAILABLE'),
  inProduction('IN_PRODUCTION'),
  fullyBooked('FULLY_BOOKED');

  const Availability(this.wireValue);

  final String wireValue;

  static Availability fromWire(String? value) =>
      values.firstWhere((a) => a.wireValue == value, orElse: () => available);
}

/// The broad field a professional works in, for directory filters.
enum ProfessionalField {
  production('PRODUCTION'),
  design('DESIGN'),
  technical('TECHNICAL'),
  other('OTHER');

  const ProfessionalField(this.wireValue);

  final String wireValue;

  static ProfessionalField fromWire(String? value) =>
      values.firstWhere((f) => f.wireValue == value, orElse: () => other);
}

/// Directory filter chips: a field, or students.
enum ProfessionalFilter {
  producers('PRODUCERS'),
  designers('DESIGNERS'),
  technical('TECHNICAL'),
  students('STUDENTS');

  const ProfessionalFilter(this.wireValue);

  final String wireValue;
}

typedef ProfessionalsQuery = ({ProfessionalFilter? filter, String query});

@immutable
class Professional {
  const Professional({
    required this.id,
    required this.name,
    required this.role,
    required this.company,
    required this.city,
    required this.yearsExperience,
    required this.skills,
    required this.availability,
    this.matchScore,
    this.avatar,
    this.verified = false,
    this.field = ProfessionalField.other,
    this.student = false,
    this.highlighted = false,
  });

  final String id;
  final String name;
  final String role;
  final String company;
  final String city;
  final int yearsExperience;
  final List<String> skills;

  /// Fit with the signed-in member's credentials, 0–100, computed by the
  /// backend; `null` when it has none. The app never calculates it.
  final int? matchScore;
  final Availability availability;
  final AppImage? avatar;
  final bool verified;

  final ProfessionalField field;

  /// An individual with student status (not an account type).
  final bool student;

  /// A Profile Highlight bought with points is active. A rewards benefit:
  /// never verification, never paid placement.
  final bool highlighted;
}

abstract interface class ProfessionalsRepository {
  /// Highlighted members first (a points reward), then the rest.
  Future<Paginated<Professional>> getProfessionals(
    PageRequest request, {
    ProfessionalsQuery query = (filter: null, query: ''),
  });
}

// Connections are not offered (decided 2026-11-10): the v1 connection
// routes are deprecated and change nothing, so the app has no Connect.
