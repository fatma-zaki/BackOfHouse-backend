import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/features/privacy/data/data_request_data.dart';
import 'package:backofhouse/features/privacy/domain/data_request.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

Map<String, Object?> _request({
  String id = 'r1',
  String type = 'DOWNLOAD',
  String status = 'DONE',
  String? expiresAt = '2026-12-27T09:00:00Z',
}) => {
  'id': id,
  'type': type,
  'status': status,
  'created_at': '2026-12-20T09:00:00Z',
  'due_at': '2027-01-19T09:00:00Z',
  'completed_at': status == 'DONE' ? '2026-12-20T09:01:00Z' : null,
  'expires_at': expiresAt,
};

void main() {
  test('lists my data requests and finds the latest of each type', () async {
    final backend = FakeBackend(
      (_) => (
        status: 200,
        body: {
          'data': [
            _request(id: 'r2', status: 'QUEUED', expiresAt: null),
            _request(id: 'r1'),
          ],
        },
      ),
    );
    final requests = await DataRequestRemoteRepository(fakeApiClient(backend))
        .getRequests();

    expect(backend.last.path, '/me/data-requests');
    expect(requests, hasLength(2));
    final latest = requests.latest(DataRequestType.download)!;
    expect(latest.id, 'r2');
    expect(latest.status.isOpen, isTrue);
    expect(requests.last.expiresAt!.toUtc(), DateTime.utc(2026, 12, 27, 9));
    expect(requests.latest(DataRequestType.delete), isNull);
  });

  test('asks to delete the account', () async {
    final backend = FakeBackend(
      (_) => (
        status: 202,
        body: {
          'data': _request(type: 'DELETE', status: 'QUEUED', expiresAt: null),
        },
      ),
    );
    final created = await DataRequestRemoteRepository(fakeApiClient(backend))
        .request(DataRequestType.delete);

    expect(backend.last.method, 'POST');
    expect(backend.last.path, '/me/data-requests');
    expect(backend.last.data, {'type': 'DELETE'});
    expect(created.type, DataRequestType.delete);
    expect(created.status, DataRequestStatus.queued);
    expect(created.completedAt, isNull);
  });

  test('a second open request of the same type is a conflict', () async {
    final backend = FakeBackend(
      (_) => (
        status: 409,
        body: {'code': 'CONFLICT', 'message': 'Already being handled'},
      ),
    );
    await expectLater(
      DataRequestRemoteRepository(fakeApiClient(backend))
          .request(DataRequestType.download),
      throwsA(
        isA<ApiException>().having(
          (e) => e.type,
          'type',
          ApiErrorType.conflict,
        ),
      ),
    );
  });
}
