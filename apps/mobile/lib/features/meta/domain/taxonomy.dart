import 'package:flutter/foundation.dart';

/// One picker option, named in the request language.
///
/// For company types, opportunity types and news topics the [id] is the enum
/// code (`PRODUCTION`, `JOB`, `MARKET`); for cities, crafts and industries it
/// is an opaque id.
@immutable
class TaxonomyEntry {
  const TaxonomyEntry({required this.id, required this.name});

  factory TaxonomyEntry.fromJson(Map<String, dynamic> json) => TaxonomyEntry(
    id: json['id']?.toString() ?? '',
    name: (json['name'] ?? '') as String,
  );

  final String id;
  final String name;
}

@immutable
class City extends TaxonomyEntry {
  const City({required super.id, required super.name, this.region});

  factory City.fromJson(Map<String, dynamic> json) {
    final region = json['region'];
    return City(
      id: json['id']?.toString() ?? '',
      name: (json['name'] ?? '') as String,
      region: region is Map<String, dynamic>
          ? TaxonomyEntry.fromJson(region)
          : null,
    );
  }

  final TaxonomyEntry? region;
}

/// The picker lists staff maintain in the back office (`GET /meta/taxonomy`),
/// active items only, in staff-defined order.
@immutable
class Taxonomy {
  const Taxonomy({
    this.cities = const [],
    this.crafts = const [],
    this.industries = const [],
    this.companyTypes = const [],
    this.opportunityTypes = const [],
    this.newsTopics = const [],
  });

  factory Taxonomy.fromJson(Map<String, dynamic> json) {
    Iterable<Map<String, dynamic>> raw(String key) =>
        ((json[key] as List?) ?? const []).whereType<Map<String, dynamic>>();
    List<TaxonomyEntry> entries(String key) =>
        raw(key).map(TaxonomyEntry.fromJson).toList();
    return Taxonomy(
      cities: raw('cities').map(City.fromJson).toList(),
      crafts: entries('crafts'),
      industries: entries('industries'),
      companyTypes: entries('company_types'),
      opportunityTypes: entries('opportunity_types'),
      newsTopics: entries('news_topics'),
    );
  }

  final List<City> cities;
  final List<TaxonomyEntry> crafts;
  final List<TaxonomyEntry> industries;
  final List<TaxonomyEntry> companyTypes;
  final List<TaxonomyEntry> opportunityTypes;
  final List<TaxonomyEntry> newsTopics;
}
