import 'package:backofhouse/features/companies/data/my_company_data.dart';
import 'package:backofhouse/features/companies/domain/company.dart';
import 'package:backofhouse/features/companies/domain/company_project.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

const _company = {
  'id': 'co1',
  'name': 'StagePro',
  'company_type': 'SUPPLIER',
  'is_verified': false,
  'capabilities': <String>[],
  'specialization': 'Rigging',
  'city': 'Riyadh',
  'description': 'Stages.',
  'services': ['Rigging'],
  'industries': <String>[],
  'open_opportunities': 0,
  'completed_projects': 1,
  'followers': 0,
  'followed': false,
};

const _project = {
  'id': 'pr1',
  'company_id': 'co1',
  'title': 'Noor Riyadh',
  'description': 'Light art.',
  'location': 'Riyadh',
  'category': 'Technical Production',
  'started_at': '2024-11-28',
  'ended_at': '2024-12-14',
  'services': ['Rigging'],
  'image_urls': <String>[],
  'client_name': null,
};

MyCompanyRemoteDataSource _source(FakeBackend backend) =>
    MyCompanyRemoteDataSource(fakeApiClient(backend));

void main() {
  test('reads the own company and the dashboard counts', () async {
    final backend = FakeBackend(
      (o) => o.path == '/company/stats'
          ? (
              status: 200,
              body: {
                'data': {
                  'live_listings': 2,
                  'new_applicants': 5,
                  'new_applicants_this_week': 3,
                  'supplier_invites': 1,
                  'profile_views': 140,
                  'profile_views_change_percent': null,
                },
              },
            )
          : (status: 200, body: {'data': _company}),
    );
    final source = _source(backend);

    final company = await source.getMyCompany();
    expect(backend.last.path, '/company');
    expect(company.name, 'StagePro');
    expect(company.capabilities, isEmpty, reason: 'sent, so no defaults');

    final stats = await source.getStats();
    expect(stats.liveListings, 2);
    expect(stats.newApplicantsThisWeek, 3);
    expect(stats.profileViewsChangePercent, isNull);
  });

  test(
    'profile edit sends the whole editable set, never name or type',
    () async {
      final backend = FakeBackend.data(_company);
      await _source(backend).updateProfile(
        const CompanyProfileDraft(
          specialization: ' Rigging ',
          city: 'Riyadh',
          description: 'Stages.',
          services: ['Rigging', ' ', 'Trussing '],
          contactEmail: 'hello@stagepro.example',
        ),
      );

      expect(backend.last.method, 'PATCH');
      expect(backend.last.path, '/company');
      expect(backend.last.data, {
        'specialization': 'Rigging',
        'city': 'Riyadh',
        'description': 'Stages.',
        'services': ['Rigging', 'Trussing'],
        'industries': <String>[],
        'contact_email': 'hello@stagepro.example',
        'contact_phone': '',
        'website': '',
      });
    },
  );

  test('portfolio: list, add, edit and delete', () async {
    final backend = FakeBackend(
      (o) => switch (o.method) {
        'GET' => (
          status: 200,
          body: {
            'data': [_project],
          },
        ),
        'DELETE' => (status: 204, body: null),
        _ => (status: o.method == 'POST' ? 201 : 200, body: {'data': _project}),
      },
    );
    final source = _source(backend);

    final projects = await source.getMyProjects();
    expect(backend.last.path, '/company/projects');
    expect(projects.single.endedAt, DateTime(2024, 12, 14));

    final draft = CompanyProjectDraft(
      title: 'Noor Riyadh',
      description: 'Light art.',
      location: 'Riyadh',
      category: 'Technical Production',
      startedAt: DateTime(2024, 11, 28),
      services: const ['Rigging'],
      clientName: '  ',
    );
    await source.addProject(draft);
    expect(backend.last.method, 'POST');
    expect(backend.last.data, {
      'title': 'Noor Riyadh',
      'description': 'Light art.',
      'location': 'Riyadh',
      'category': 'Technical Production',
      'started_at': '2024-11-28',
      'ended_at': null,
      'services': ['Rigging'],
      'client_name': null,
    });

    await source.updateProject('pr1', draft);
    expect(backend.last.method, 'PATCH');
    expect(backend.last.path, '/company/projects/pr1');

    await source.deleteProject('pr1');
    expect(backend.last.method, 'DELETE');
    expect(backend.last.path, '/company/projects/pr1');
  });
}
