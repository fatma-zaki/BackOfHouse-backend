import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/features/applications/domain/application.dart';
import 'package:backofhouse/features/notifications/data/notifications_data.dart';
import 'package:backofhouse/features/notifications/domain/app_notification.dart';
import 'package:backofhouse/features/profile/data/verification_data.dart';
import 'package:backofhouse/features/profile/domain/verification.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

Map<String, Object?> _notification(String id, {Object? update}) => {
  'id': id,
  'category': 'OPPORTUNITIES',
  'title': 'Server title',
  'body': 'Body',
  'created_at': '2026-12-01T09:30:00Z',
  'target_type': 'OPPORTUNITY',
  'target_id': 'op1',
  'source': 'Midan Hub',
  'points_delta': null,
  'read': false,
  'application_update': update,
};

void main() {
  group('Verification', () {
    test('reads the request with files keyed by document', () async {
      final backend = FakeBackend.data({
        'status': 'IN_REVIEW',
        'files': {'IDENTITY': 'iqama.pdf', 'EXPERIENCE': 'letter.png'},
        'submitted_at': '2026-12-01T10:00:00Z',
      });
      final request = await VerificationRemoteRepository(fakeApiClient(backend))
          .getMyRequest();

      expect(backend.last.path, '/me/verification');
      expect(request.status, VerificationRequestStatus.inReview);
      expect(request.files, {
        VerificationDocument.identity: 'iqama.pdf',
        VerificationDocument.experience: 'letter.png',
      });
      expect(request.canSubmit, isFalse, reason: 'already in review');
    });

    test('uploads one document as multipart with its media type', () async {
      final backend = FakeBackend.data({
        'status': 'DRAFT',
        'files': {'IDENTITY': 'iqama.pdf'},
      });
      final request = await VerificationRemoteRepository(fakeApiClient(backend))
          .upload(
            VerificationDocument.identity,
            fileName: 'iqama.pdf',
            bytes: const [37, 80, 68, 70],
          );

      expect(backend.last.method, 'POST');
      expect(backend.last.path, '/me/verification/documents');
      final form = backend.last.data as FormData;
      expect(Map.fromEntries(form.fields), {'document': 'IDENTITY'});
      final file = form.files.single;
      expect(file.key, 'file');
      expect(file.value.filename, 'iqama.pdf');
      expect(file.value.contentType.toString(), 'application/pdf');
      expect(request.nextDocument, VerificationDocument.experience);
    });

    test('media types follow the extension', () {
      String type(String name) =>
          VerificationRemoteRepository.mediaTypeFor(name).toString();
      expect(type('ID.JPG'), 'image/jpeg');
      expect(type('scan.jpeg'), 'image/jpeg');
      expect(type('a.png'), 'image/png');
      expect(type('a.heic'), 'application/octet-stream');
    });

    test(
      'a locked request and an oversized file map to clear errors',
      () async {
        Future<ApiException> fail(int status, String code) async {
          final backend = FakeBackend(
            (_) => (status: status, body: {'code': code, 'message': code}),
          );
          try {
            await VerificationRemoteRepository(fakeApiClient(backend)).submit();
          } on ApiException catch (e) {
            return e;
          }
          throw StateError('expected a failure');
        }

        expect(
          (await fail(409, 'VERIFICATION_LOCKED')).type,
          ApiErrorType.conflict,
        );
        expect(
          (await fail(413, 'FILE_TOO_LARGE')).type,
          ApiErrorType.fileTooLarge,
        );
      },
    );
  });

  group('Notifications', () {
    test('reads every page up to the cap, newest first', () async {
      final backend = FakeBackend((o) {
        final page = o.queryParameters['page'] as int;
        return (
          status: 200,
          body: {
            'data': [_notification('n$page')],
            'meta': {'page': page, 'page_size': 50, 'has_more': page < 2},
          },
        );
      });
      final list = await NotificationsRemoteDataSource(fakeApiClient(backend))
          .getNotifications();

      expect(list.map((n) => n.id), ['n1', 'n2']);
      expect(backend.requests.map((r) => r.queryParameters['page']), [1, 2]);
      expect(backend.requests.first.queryParameters['page_size'], 50);
    });

    test('maps enums, the target and the application update', () {
      final n = notificationFromJson(
        _notification(
          'n1',
          update: {
            'application_id': 'a1',
            'opportunity_title': 'Stage Manager',
            'status': 'SHORTLISTED',
          },
        ),
      );
      expect(n.category, NotificationCategory.opportunities);
      expect(n.targetType, NotificationTargetType.opportunity);
      expect(n.targetId, 'op1');
      expect(n.createdAt.isUtc, isFalse, reason: 'shown in local time');
      expect(n.applicationUpdate?.status, ApplicationStatus.shortlisted);
      expect(n.pointsDelta, isNull);
    });

    test('mark one and mark all read', () async {
      final backend = FakeBackend((_) => (status: 204, body: null));
      final source = NotificationsRemoteDataSource(fakeApiClient(backend));

      await source.markRead('n1');
      expect(backend.last.method, 'POST');
      expect(backend.last.path, '/me/notifications/n1/read');
      await source.markAllRead();
      expect(backend.last.path, '/me/notifications/read-all');
    });
  });
}
