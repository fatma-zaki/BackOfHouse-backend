import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/features/opportunities/domain/opportunity.dart';
import 'package:backofhouse/features/supplier_responses/data/supplier_requests_data.dart';
import 'package:backofhouse/features/supplier_responses/domain/supplier_response.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

const _buyer = {
  'id': 'co1',
  'name': 'Midan Events',
  'company_type': 'EVENT_ORGANIZER',
  'is_verified': true,
};
const _responder = {
  'id': 'co2',
  'name': 'StagePro',
  'company_type': 'SUPPLIER',
  'is_verified': false,
};

const _request = {
  'id': 'rq1',
  'type': 'SUPPLIER_REQUEST',
  'status': 'PUBLISHED',
  'title': 'Truss for 3 days',
  'company': _buyer,
  'city': 'Riyadh',
  'summary': 'Truss',
  'posted_at': '2026-12-01T09:00:00Z',
  'applicants': 2,
  'supplier_types': ['SUPPLIER'],
};

Map<String, Object?> _response({String status = 'SUBMITTED'}) => {
  'id': 'rs1',
  'request_id': 'rq1',
  'request_title': 'Truss for 3 days',
  'buyer': _buyer,
  'responder': _responder,
  'message': 'We can do it.',
  'proposed_price': 'SAR 18,000',
  'setup_time': null,
  'status': status,
  'submitted_at': '2026-12-02T10:00:00Z',
  'updated_at': '2026-12-03T10:00:00Z',
  'projects': [
    {
      'id': 'pr1',
      'company_id': 'co2',
      'title': 'Noor Riyadh',
      'description': 'Light art.',
      'location': 'Riyadh',
      'category': 'Technical Production',
      'started_at': '2024-11-28',
      'ended_at': null,
      'services': <String>[],
      'image_urls': <String>[],
      'client_name': null,
    },
  ],
};

void main() {
  test('responder: invited requests, one request, own responses', () async {
    final backend = FakeBackend(
      (o) => switch (o.path) {
        '/company/supplier-requests/invited' => (
          status: 200,
          body: {
            'data': [_request],
          },
        ),
        '/company/supplier-requests/rq1' => (
          status: 200,
          body: {'data': _request},
        ),
        _ => (
          status: 200,
          body: {
            'data': [_response()],
          },
        ),
      },
    );
    final source = SupplierRequestsRemoteDataSource(fakeApiClient(backend));

    final invited = await source.getInvitedRequests();
    expect(invited.single.type, OpportunityType.supplierRequest);
    expect((await source.getRequest('rq1')).applicants, 2);

    final mine = await source.getMyResponses();
    expect(backend.last.path, '/company/supplier-responses');
    final r = mine.single;
    expect(r.buyer.name, 'Midan Events');
    expect(r.responder.verified, isFalse);
    expect(r.proposedPrice, 'SAR 18,000');
    expect(r.setupTime, isNull);
    expect(r.projects.single.title, 'Noor Riyadh');
    expect(r.status, SupplierResponseStatus.submitted);
  });

  test('submits a response with blank fields as null', () async {
    final backend = FakeBackend(
      (_) => (status: 201, body: {'data': _response()}),
    );
    await SupplierRequestsRemoteDataSource(fakeApiClient(backend))
        .submitResponse(
          const SupplierResponseDraft(
            requestId: 'rq1',
            message: ' We can do it. ',
            proposedPrice: ' ',
            setupTime: '2 days on site',
            projectIds: ['pr1'],
          ),
        );

    expect(backend.last.method, 'POST');
    expect(backend.last.path, '/company/supplier-responses');
    expect(backend.last.data, {
      'request_id': 'rq1',
      'message': 'We can do it.',
      'proposed_price': null,
      'setup_time': '2 days on site',
      'project_ids': ['pr1'],
    });
  });

  test('buyer: responses to a request, one response, select', () async {
    final backend = FakeBackend(
      (o) => o.path.endsWith('/responses')
          ? (
              status: 200,
              body: {
                'data': [_response()],
              },
            )
          : (status: 200, body: {'data': _response(status: 'SELECTED')}),
    );
    final source = SupplierRequestsRemoteDataSource(fakeApiClient(backend));

    await source.getResponsesToMyRequest('rq1');
    expect(backend.last.path, '/company/supplier-requests/rq1/responses');
    await source.getResponse('rs1');
    expect(backend.last.path, '/company/supplier-responses/rs1');

    final selected = await source.updateResponseStatus(
      'rs1',
      SupplierResponseStatus.selected,
    );
    expect(backend.last.method, 'POST');
    expect(backend.last.path, '/company/supplier-responses/rs1/status');
    expect(backend.last.data, {'status': 'SELECTED'});
    expect(selected.status, SupplierResponseStatus.selected);
  });

  test('a second response maps to its own message', () async {
    final backend = FakeBackend(
      (_) => (
        status: 409,
        body: {'code': 'ALREADY_RESPONDED', 'message': 'x'},
      ),
    );
    await expectLater(
      SupplierRequestsRemoteDataSource(fakeApiClient(backend)).submitResponse(
        const SupplierResponseDraft(requestId: 'rq1', message: 'Hi'),
      ),
      throwsA(
        isA<ApiException>().having(
          (e) => e.type,
          'type',
          ApiErrorType.alreadyResponded,
        ),
      ),
    );
  });
}
