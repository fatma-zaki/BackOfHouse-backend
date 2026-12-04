import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/companies/data/companies_data.dart';
import 'package:backofhouse/features/companies/domain/company_capability.dart';
import 'package:backofhouse/features/companies/domain/company_type.dart';
import 'package:backofhouse/features/discover/data/discover_counts_data.dart';
import 'package:backofhouse/features/professionals/data/professionals_data.dart';
import 'package:backofhouse/features/professionals/domain/professional.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

/// A `Company` as the contract shapes it.
Map<String, Object?> _company({bool followed = false, int followers = 12}) => {
  'id': 'co1',
  'name': 'StagePro',
  'company_type': 'PRODUCTION',
  'logo_url': null,
  'is_verified': true,
  'capabilities': ['CREATE_SUPPLIER_REQUEST'],
  'specialization': 'Staging & Rigging',
  'city': 'Riyadh',
  'description': 'Stages for the region.',
  'services': ['Rigging', 'Trussing'],
  'industries': ['Concerts'],
  'contact_email': 'hello@stagepro.example',
  'contact_phone': '',
  'website': null,
  'cover_url': null,
  'open_opportunities': 3,
  'completed_projects': 9,
  'followers': followers,
  'followed': followed,
};

const _professional = {
  'id': 'p1',
  'name': 'Sara Ahmed',
  'role': 'Stage Manager',
  'company': 'StagePro',
  'city': 'Riyadh',
  'years_experience': 6,
  'skills': ['Lighting'],
  'availability': 'IN_PRODUCTION',
  'avatar_url': null,
  'verified': true,
  'connected': false,
  'field': 'PRODUCTION',
  'student': false,
  'highlighted': true,
  'match_score': null,
};

Map<String, Object?> _page(List<Object?> items, {bool more = false}) => {
  'data': items,
  'meta': {'page': 1, 'page_size': 20, 'has_more': more},
};

void main() {
  group('Companies', () {
    test(
      'directory: filters, search and paging go out as the contract names them',
      () async {
        final backend = FakeBackend(
          (_) => (status: 200, body: _page([_company()], more: true)),
        );
        final page = await CompaniesRemoteDataSource(fakeApiClient(backend))
            .getCompanies(
              const PageRequest(page: 2),
              query: (type: CompanyType.production, query: ' stage '),
            );

        expect(backend.last.path, '/companies');
        expect(backend.last.queryParameters, {
          'page': 2,
          'page_size': 20,
          'type': 'PRODUCTION',
          'q': 'stage',
        });
        expect(page.hasMore, isTrue);

        final c = page.items.single;
        expect(c.type, CompanyType.production);
        expect(c.verified, isTrue);
        expect(c.capabilities, {CompanyCapability.createSupplierRequest});
        expect(c.contactEmail, 'hello@stagepro.example');
        expect(c.contactPhone, isNull, reason: 'empty means not given');
        expect(c.openOpportunities, 3);
        expect(c.followers, 12);
      },
    );

    test("Companies to Watch asks for the editors' pick only", () async {
      final backend = FakeBackend((_) => (status: 200, body: _page([])));
      await CompaniesRemoteDataSource(fakeApiClient(backend))
          .getCompanies(const PageRequest(pageSize: 5), editorsPick: true);

      expect(backend.last.queryParameters, {
        'page': 1,
        'page_size': 5,
        'editors_pick': true,
      });
    });

    test(
      'follow is PUT, unfollow is DELETE, both answer the company',
      () async {
        final backend = FakeBackend(
          (o) => (
            status: 200,
            body: {
              'data': _company(
                followed: o.method == 'PUT',
                followers: o.method == 'PUT' ? 13 : 12,
              ),
            },
          ),
        );
        final source = CompaniesRemoteDataSource(fakeApiClient(backend));

        final followed = await source.setFollowing('co1', following: true);
        expect(backend.last.method, 'PUT');
        expect(backend.last.path, '/companies/co1/follow');
        expect(followed.followed, isTrue);
        expect(followed.followers, 13);

        final unfollowed = await source.setFollowing('co1', following: false);
        expect(backend.last.method, 'DELETE');
        expect(unfollowed.followed, isFalse);
      },
    );

    test('portfolio parses dates, images and the optional client', () async {
      final source = CompaniesRemoteDataSource(
        fakeApiClient(
          FakeBackend(
            (o) => (
              status: 200,
              body: {
                'data': [
                  {
                    'id': 'pr1',
                    'company_id': 'co1',
                    'title': 'Noor Riyadh',
                    'description': 'Light art festival.',
                    'location': 'Riyadh',
                    'category': 'Technical Production',
                    'started_at': '2024-11-28',
                    'ended_at': null,
                    'services': ['Rigging'],
                    'image_urls': ['https://cdn.test/1.jpg'],
                    'client_name': null,
                  },
                ],
              },
            ),
          ),
        ),
      );
      final project = (await source.getProjects('co1')).single;
      expect(project.startedAt, DateTime(2024, 11, 28));
      expect(project.endedAt, isNull);
      expect(project.images, hasLength(1));
      expect(project.clientName, isNull);
    });
  });

  group('Professionals', () {
    test('filter and search map to the contract', () async {
      final backend = FakeBackend(
        (_) => (status: 200, body: _page([_professional])),
      );
      final page = await ProfessionalsRemoteDataSource(fakeApiClient(backend))
          .getProfessionals(
            const PageRequest(),
            query: (filter: ProfessionalFilter.students, query: ''),
          );

      expect(backend.last.path, '/professionals');
      expect(backend.last.queryParameters, {
        'page': 1,
        'page_size': 20,
        'filter': 'STUDENTS',
      });
      final p = page.items.single;
      expect(p.availability, Availability.inProduction);
      expect(p.field, ProfessionalField.production);
      expect(p.highlighted, isTrue);
      expect(p.matchScore, isNull, reason: 'only the backend scores matches');
    });
  });

  test('Discover counts come from one call', () async {
    final backend = FakeBackend.data({
      'companies': 41,
      'professionals': 310,
      'events': 7,
      'opportunities': 18,
    });
    final counts = await DiscoverCountsRemoteSource(fakeApiClient(backend))
        .counts();

    expect(backend.requests.single.path, '/discover/counts');
    expect(counts, (
      companies: 41,
      professionals: 310,
      events: 7,
      opportunities: 18,
    ));
  });
}
