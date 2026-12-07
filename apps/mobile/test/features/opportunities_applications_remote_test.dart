import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/applications/data/applicants_data.dart';
import 'package:backofhouse/features/applications/data/applications_data.dart';
import 'package:backofhouse/features/applications/domain/application.dart';
import 'package:backofhouse/features/companies/domain/company_type.dart';
import 'package:backofhouse/features/opportunities/data/company_opportunities_data.dart';
import 'package:backofhouse/features/opportunities/data/opportunities_data.dart';
import 'package:backofhouse/features/opportunities/domain/opportunity.dart';
import 'package:backofhouse/features/profile/domain/profile_status.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

const _company = {
  'id': 'co1',
  'name': 'Midan Events',
  'company_type': 'EVENT_ORGANIZER',
  'is_verified': true,
};

Map<String, Object?> _opportunity({
  String id = 'op1',
  String type = 'JOB',
  String status = 'PUBLISHED',
  Object? revision,
}) => {
  'id': id,
  'type': type,
  'status': status,
  'title': 'Stage Manager',
  'company': _company,
  'city': 'Riyadh',
  'summary': 'Run the stage.',
  'description': 'Long text.',
  'posted_at': '2026-12-01T09:00:00Z',
  'closes_at': '2026-12-31T20:59:59Z',
  'work_setup': 'ON_SITE',
  'employment_type': 'FULL_TIME',
  'compensation': 'SAR 12k / mo',
  'duration': null,
  'responsibilities': ['Cue calls'],
  'requirements': ['3 years'],
  'skills': ['Show calling'],
  'applicants': 7,
  'match_score': null,
  'match_reasons': <String>[],
  'supplier_types': <String>[],
  'reviewer_note': null,
  'revision': revision,
};

const _snapshot = {
  'name': 'Sara',
  'headline': 'Stage manager',
  'profile_status': 'STUDENT',
  'verification_level': 2,
  'verified': true,
  'city': 'Jeddah',
  'skills': ['Cueing'],
  'avatar_url': null,
};

const _experience = {
  'id': 'ex1',
  'role': 'ASM',
  'company': 'Sela',
  'start': '2024-01-01',
  'end': null,
};

Map<String, Object?> _application({String status = 'SUBMITTED'}) => {
  'id': 'ap1',
  'reference': 'ME-8841',
  'opportunity_id': 'op1',
  'opportunity_title': 'Stage Manager',
  'opportunity_type': 'JOB',
  'company': _company,
  'city': 'Riyadh',
  'employment_type': 'FULL_TIME',
  'compensation': null,
  'status': status,
  'submitted_at': '2026-12-02T10:00:00Z',
  'updated_at': '2026-12-03T10:00:00Z',
  'applicant': _snapshot,
  'message': 'Hello',
  'experience': [_experience],
  'projects': <Object>[],
};

Map<String, Object?> _applicantView({Object? contact}) => {
  'application_id': 'ap1',
  'reference': 'ME-8841',
  'opportunity_id': 'op1',
  'opportunity_title': 'Stage Manager',
  'status': 'CONTACT',
  'submitted_at': '2026-12-02T10:00:00Z',
  'updated_at': '2026-12-03T10:00:00Z',
  'applicant': _snapshot,
  'experience': [_experience],
  'projects': <Object>[],
  'message': null,
  'contact': contact,
};

void main() {
  group('Opportunities', () {
    test('lists a page with type and query, mapping the listing', () async {
      final backend = FakeBackend(
        (_) => (
          status: 200,
          body: {
            'data': [_opportunity()],
            'meta': {'page': 1, 'page_size': 20, 'has_more': false},
          },
        ),
      );
      final page = await OpportunitiesRemoteDataSource(fakeApiClient(backend))
          .getOpportunities(
            (type: OpportunityType.job, query: ' stage '),
            const PageRequest(),
          );

      expect(backend.last.path, '/opportunities');
      expect(backend.last.queryParameters, {
        'page': 1,
        'page_size': 20,
        'type': 'JOB',
        'q': 'stage',
      });
      final o = page.items.single;
      expect(o.company.verified, isTrue);
      expect(o.employment, EmploymentType.fullTime);
      expect(o.workSetup, WorkSetup.onSite);
      expect(o.applicants, 7);
      expect(o.matchScore, isNull, reason: 'the app never invents a score');
      expect(o.closesAt!.isUtc, isFalse);
      expect(o.duration, isNull);
    });

    test('one listing, a company\'s listings and the open count', () async {
      final backend = FakeBackend(
        (o) => switch (o.path) {
          '/discover/counts' => (
            status: 200,
            body: {
              'data': {
                'companies': 1,
                'professionals': 2,
                'events': 3,
                'opportunities': 42,
              },
            },
          ),
          '/companies/co1/opportunities' => (
            status: 200,
            body: {
              'data': [_opportunity()],
            },
          ),
          _ => (status: 200, body: {'data': _opportunity()}),
        },
      );
      final source = OpportunitiesRemoteDataSource(fakeApiClient(backend));

      expect((await source.getOpportunity('op1')).title, 'Stage Manager');
      expect(backend.last.path, '/opportunities/op1');
      expect(await source.getByCompany('co1'), hasLength(1));
      expect(await source.countActive(), 42);
    });
  });

  group('Company listings', () {
    test('draft input sends only what the type uses', () async {
      final backend = FakeBackend.data(_opportunity(status: 'DRAFT'));
      final source = CompanyOpportunitiesRemoteDataSource(
        fakeApiClient(backend),
      );

      await source.createDraft(
        OpportunityDraft(
          type: OpportunityType.supplierRequest,
          title: ' Rigging ',
          city: 'Riyadh',
          responsibilities: const ['a', ' '],
          supplierTypes: const [CompanyType.supplier],
          employment: EmploymentType.contract,
          workSetup: WorkSetup.remote,
          closesAt: DateTime.utc(2027, 1, 15, 12),
        ),
      );

      expect(backend.last.method, 'POST');
      expect(backend.last.path, '/company/opportunities');
      expect(backend.last.data, {
        'type': 'SUPPLIER_REQUEST',
        'title': 'Rigging',
        'city': 'Riyadh',
        'summary': '',
        'description': '',
        'employment_type': null,
        'compensation': '',
        'duration': '',
        'responsibilities': ['a'],
        'requirements': <String>[],
        'skills': <String>[],
        'supplier_types': ['SUPPLIER'],
        'closes_at': '2027-01-15T12:00:00.000Z',
        'work_setup': null,
      });
    });

    test('lifecycle calls hit their endpoints', () async {
      final backend = FakeBackend.data(_opportunity());
      final source = CompanyOpportunitiesRemoteDataSource(
        fakeApiClient(backend),
      );
      const draft = OpportunityDraft(type: OpportunityType.job);

      Future<String> call(Future<Object?> Function() f) async {
        await f();
        return '${backend.last.method} ${backend.last.path}';
      }

      expect(
        await call(() => source.getMyOpportunity('op1')),
        'GET /company/opportunities/op1',
      );
      expect(
        await call(() => source.updateDraft('op1', draft)),
        'PATCH /company/opportunities/op1',
      );
      expect(
        await call(() => source.submitForReview('op1')),
        'POST /company/opportunities/op1/submit',
      );
      expect(
        await call(() => source.returnToDraft('op1')),
        'POST /company/opportunities/op1/return-to-draft',
      );
      expect(
        await call(() => source.close('op1')),
        'POST /company/opportunities/op1/close',
      );
      expect(
        await call(() => source.startRevision('op1')),
        'POST /company/opportunities/op1/revision',
      );
      expect(
        await call(() => source.updateRevision('op1', draft)),
        'PATCH /company/opportunities/op1/revision',
      );
      expect(
        await call(() => source.submitRevisionForReview('op1')),
        'POST /company/opportunities/op1/revision/submit',
      );
    });

    test('reads the pending revision and the reviewer note', () async {
      final backend = FakeBackend(
        (_) => (
          status: 200,
          body: {
            'data': [
              _opportunity(
                revision: {
                  'status': 'CHANGES_REQUESTED',
                  'reviewer_note': 'Add pay',
                  'draft': {'type': 'JOB', 'title': 'Stage Manager II'},
                },
              ),
            ],
          },
        ),
      );
      final list = await CompanyOpportunitiesRemoteDataSource(
        fakeApiClient(backend),
      ).getMyOpportunities();

      final revision = list.single.revision!;
      expect(revision.status, OpportunityStatus.changesRequested);
      expect(revision.reviewerNote, 'Add pay');
      expect(revision.draft.title, 'Stage Manager II');
      expect(OpportunityLifecycle.canStartRevision(list.single), isFalse);
    });

    test('an unverified company submitting a job gets a clear error', () async {
      final backend = FakeBackend(
        (_) => (
          status: 422,
          body: {'code': 'COMPANY_NOT_VERIFIED', 'message': 'x'},
        ),
      );
      await expectLater(
        CompanyOpportunitiesRemoteDataSource(
          fakeApiClient(backend),
        ).submitForReview('op1'),
        throwsA(
          isA<ApiException>().having(
            (e) => e.type,
            'type',
            ApiErrorType.companyNotVerified,
          ),
        ),
      );
    });
  });

  group('Applications', () {
    test('lists, applies and withdraws', () async {
      final backend = FakeBackend(
        (o) => o.method == 'GET'
            ? (
                status: 200,
                body: {
                  'data': [_application()],
                },
              )
            : (
                status: o.path.endsWith('withdraw') ? 200 : 201,
                body: {
                  'data': _application(
                    status: o.path.endsWith('withdraw')
                        ? 'WITHDRAWN'
                        : 'SUBMITTED',
                  ),
                },
              ),
      );
      final source = ApplicationsRemoteDataSource(fakeApiClient(backend));

      final mine = await source.getMyApplications();
      expect(backend.last.path, '/me/applications');
      final a = mine.single;
      expect(a.reference, 'ME-8841');
      expect(a.statement, 'Hello');
      expect(a.applicant.profileStatus, ProfileStatus.student);
      expect(a.experience.single.end, isNull);
      expect(a.company.name, 'Midan Events');

      await source.submit(
        const ApplicationDraft(
          opportunityId: 'op1',
          experienceIds: ['ex1'],
          statement: '  ',
        ),
      );
      expect(backend.last.method, 'POST');
      expect(backend.last.data, {
        'opportunity_id': 'op1',
        'experience_ids': ['ex1'],
        'project_ids': <String>[],
        'message': null,
      });

      final withdrawn = await source.withdraw('ap1');
      expect(backend.last.path, '/me/applications/ap1/withdraw');
      expect(withdrawn.status, ApplicationStatus.withdrawn);
    });

    test('apply errors map to their own messages', () async {
      Future<ApiErrorType> fail(int status, String code) async {
        final backend = FakeBackend(
          (_) => (status: status, body: {'code': code, 'message': code}),
        );
        try {
          await ApplicationsRemoteDataSource(
            fakeApiClient(backend),
          ).submit(const ApplicationDraft(opportunityId: 'op1'));
        } on ApiException catch (e) {
          return e.type;
        }
        throw StateError('expected a failure');
      }

      expect(await fail(409, 'ALREADY_APPLIED'), ApiErrorType.alreadyApplied);
      expect(await fail(403, 'NOT_ELIGIBLE'), ApiErrorType.notEligible);
    });
  });

  group('Applicants', () {
    test('per listing, recent, one, and a status move', () async {
      final backend = FakeBackend(
        (o) => o.method == 'GET' && !o.path.startsWith('/company/applicants/ap')
            ? (
                status: 200,
                body: {
                  'data': [_applicantView()],
                },
              )
            : (
                status: 200,
                body: {
                  'data': _applicantView(
                    contact: {'email': 'sara@example.com', 'phone': null},
                  ),
                },
              ),
      );
      final source = ApplicantsRemoteDataSource(fakeApiClient(backend));

      final list = await source.getApplicants('op1');
      expect(backend.last.path, '/company/opportunities/op1/applicants');
      expect(list.single.contact, isNull, reason: 'nothing shared');

      await source.getRecentApplicants(limit: 3);
      expect(backend.last.path, '/company/applicants/recent');
      expect(backend.last.queryParameters, {'limit': 3});

      final one = await source.getApplicant('ap1');
      expect(backend.last.path, '/company/applicants/ap1');
      expect(one.contact?.email, 'sara@example.com');
      expect(one.contact?.phone, isNull);

      await source.updateStatus('ap1', ApplicationStatus.accepted);
      expect(backend.last.method, 'POST');
      expect(backend.last.path, '/company/applicants/ap1/status');
      expect(backend.last.data, {'status': 'ACCEPTED'});
    });
  });
}
