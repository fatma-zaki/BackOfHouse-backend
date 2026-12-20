import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/support/data/support_data.dart';
import 'package:backofhouse/features/support/domain/support.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

Map<String, Object?> _ticket({
  String status = 'WAITING_ON_MEMBER',
  String? rating,
  bool canRate = false,
}) => {
  'id': 't1',
  'number': 1042,
  'subject': 'Points are missing',
  'category': 'POINTS',
  'status': status,
  'created_at': '2026-12-10T09:00:00Z',
  'last_message_at': '2026-12-11T12:30:00Z',
  'rating': rating,
  'can_rate': canRate,
};

const _attachment = {
  'id': 'up1',
  'name': 'receipt.pdf',
  'mime': 'application/pdf',
  'size': 2048,
  'url': 'https://files.test/up1?sig=x',
};

Map<String, Object?> _message(String id, String from, {bool files = false}) => {
  'id': id,
  'from': from,
  'author_name': from == 'ME' ? 'Huda' : 'Back of House',
  'body': 'Hello from $from',
  'attachments': files ? [_attachment] : <Object>[],
  'created_at': '2026-12-10T09:00:00Z',
};

void main() {
  test('lists my requests, paged', () async {
    final backend = FakeBackend(
      (_) => (
        status: 200,
        body: {
          'data': [_ticket()],
          'meta': {'page': 1, 'page_size': 20, 'has_more': false},
        },
      ),
    );
    final page = await SupportRemoteRepository(fakeApiClient(backend))
        .getTickets(const PageRequest());

    expect(backend.last.path, '/me/support/tickets');
    expect(backend.last.queryParameters, {'page': 1, 'page_size': 20});
    final ticket = page.items.single;
    expect(ticket.number, 1042);
    expect(ticket.category, SupportCategory.points);
    expect(ticket.status, SupportTicketStatus.waitingOnMember);
    expect(ticket.lastMessageAt.toUtc(), DateTime.utc(2026, 12, 11, 12, 30));
    expect(ticket.rating, isNull);
  });

  test('reads a request with its conversation and files', () async {
    final backend = FakeBackend(
      (_) => (
        status: 200,
        body: {
          'data': {
            ..._ticket(status: 'SOLVED', canRate: true),
            'messages': [
              _message('m1', 'ME', files: true),
              _message('m2', 'SUPPORT'),
            ],
          },
        },
      ),
    );
    final detail = await SupportRemoteRepository(fakeApiClient(backend))
        .getTicket('t1');

    expect(backend.last.path, '/me/support/tickets/t1');
    expect(detail.ticket.canRate, isTrue);
    expect(detail.messages.map((m) => m.fromMe), [true, false]);
    expect(detail.messages.first.attachments.single.name, 'receipt.pdf');
    expect(detail.messages.last.authorName, 'Back of House');
  });

  test('opens a request with its uploaded files', () async {
    final backend = FakeBackend(
      (_) => (
        status: 201,
        body: {
          'data': {
            ..._ticket(status: 'OPEN'),
            'messages': [_message('m1', 'ME')],
          },
        },
      ),
    );
    final detail = await SupportRemoteRepository(fakeApiClient(backend)).open(
      subject: '  Points are missing ',
      category: SupportCategory.points,
      message: ' They never arrived. ',
      attachmentIds: ['up1'],
    );

    expect(backend.last.method, 'POST');
    expect(backend.last.path, '/support/tickets');
    expect(backend.last.data, {
      'subject': 'Points are missing',
      'category': 'POINTS',
      'message': 'They never arrived.',
      'attachment_upload_ids': ['up1'],
    });
    expect(detail.ticket.status, SupportTicketStatus.open);
  });

  test('uploads a file as multipart', () async {
    final backend = FakeBackend(
      (_) => (status: 201, body: {'data': _attachment}),
    );
    final attachment = await SupportRemoteRepository(fakeApiClient(backend))
        .uploadAttachment(fileName: 'receipt.pdf', bytes: [1, 2, 3]);

    expect(backend.last.path, '/support/attachments');
    final form = backend.last.data as FormData;
    expect(form.files.single.key, 'file');
    expect(form.files.single.value.filename, 'receipt.pdf');
    expect(form.files.single.value.contentType.toString(), 'application/pdf');
    expect(attachment.id, 'up1');
  });

  test(
    'replies without attachments and rates without an empty comment',
    () async {
      final backend = FakeBackend(
        (options) => options.path.endsWith('/rating')
            ? (
                status: 200,
                body: {'data': _ticket(status: 'SOLVED', rating: 'GOOD')},
              )
            : (status: 201, body: {'data': _message('m3', 'ME')}),
      );
      final repository = SupportRemoteRepository(fakeApiClient(backend));

      final message = await repository.reply('t1', body: ' Here it is. ');
      expect(backend.last.path, '/me/support/tickets/t1/messages');
      expect(backend.last.data, {'body': 'Here it is.'});
      expect(message.fromMe, isTrue);

      final rated = await repository.rate(
        't1',
        rating: SupportRating.good,
        comment: '   ',
      );
      expect(backend.last.path, '/me/support/tickets/t1/rating');
      expect(backend.last.data, {'rating': 'GOOD', 'comment': null});
      expect(rated.rating, SupportRating.good);
    },
  );

  test('a reply on a closed request is a conflict with its code', () async {
    final backend = FakeBackend(
      (_) => (
        status: 409,
        body: {'code': 'INVALID_TRANSITION', 'message': 'Ticket is closed'},
      ),
    );
    await expectLater(
      SupportRemoteRepository(fakeApiClient(backend)).reply('t1', body: 'Hi'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.type, 'type', ApiErrorType.conflict)
            .having((e) => e.code, 'code', 'INVALID_TRANSITION'),
      ),
    );
  });
}
