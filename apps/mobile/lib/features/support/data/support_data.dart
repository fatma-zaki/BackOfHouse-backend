import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/data/mock_support.dart';
import '../../../core/l10n/content_language.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/utils/paginated.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../../profile/data/verification_data.dart';
import '../domain/support.dart';

/// contracts/app support payloads.
abstract final class SupportJson {
  static SupportTicket ticket(Map<String, dynamic> json) => SupportTicket(
    id: json['id']?.toString() ?? '',
    number: (json['number'] as num?)?.toInt() ?? 0,
    subject: (json['subject'] ?? '') as String,
    category: SupportCategory.fromWire(json['category'] as String?),
    status: SupportTicketStatus.fromWire(json['status'] as String?),
    createdAt: _date(json['created_at']),
    lastMessageAt: _date(json['last_message_at'] ?? json['created_at']),
    rating: SupportRating.fromWire(json['rating'] as String?),
    canRate: json['can_rate'] == true,
  );

  static SupportTicketDetail detail(Map<String, dynamic> json) {
    final messages = json['messages'];
    return SupportTicketDetail(
      ticket: ticket(json),
      messages: [
        if (messages is List)
          for (final m in messages)
            if (m is Map<String, dynamic>) message(m),
      ],
    );
  }

  static SupportMessage message(Map<String, dynamic> json) {
    final attachments = json['attachments'];
    return SupportMessage(
      id: json['id']?.toString() ?? '',
      fromMe: json['from'] == 'ME',
      authorName: (json['author_name'] ?? '') as String,
      body: (json['body'] ?? '') as String,
      createdAt: _date(json['created_at']),
      attachments: [
        if (attachments is List)
          for (final a in attachments)
            if (a is Map<String, dynamic>) attachment(a),
      ],
    );
  }

  static SupportAttachment attachment(Map<String, dynamic> json) =>
      SupportAttachment(
        id: json['id']?.toString() ?? '',
        name: (json['name'] ?? '') as String,
        mime: (json['mime'] ?? '') as String,
        size: (json['size'] as num?)?.toInt() ?? 0,
        url: (json['url'] ?? '') as String,
      );

  static DateTime _date(Object? value) =>
      DateTime.tryParse(value?.toString() ?? '')?.toLocal() ??
      DateTime.fromMillisecondsSinceEpoch(0);
}

/// Support over the app API (`/support/*`, `/me/support/*`).
class SupportRemoteRepository implements SupportRepository {
  const SupportRemoteRepository(this._api);

  final ApiClient _api;

  @override
  Future<Paginated<SupportTicket>> getTickets(PageRequest request) async =>
      ApiEnvelope.page(
        await _api.get<dynamic>(
          ApiEndpoints.mySupportTickets,
          queryParameters: ApiEnvelope.pageQuery(request),
        ),
        SupportJson.ticket,
      );

  @override
  Future<SupportTicketDetail> getTicket(String id) async => SupportJson.detail(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.mySupportTicket(id))),
  );

  @override
  Future<SupportTicketDetail> open({
    required String subject,
    required SupportCategory category,
    required String message,
    List<String> attachmentIds = const [],
  }) async => SupportJson.detail(
    ApiEnvelope.data(
      await _api.post<dynamic>(
        ApiEndpoints.supportTickets,
        data: {
          'subject': subject.trim(),
          'category': category.wireValue,
          'message': message.trim(),
          if (attachmentIds.isNotEmpty) 'attachment_upload_ids': attachmentIds,
        },
      ),
    ),
  );

  @override
  Future<SupportAttachment> uploadAttachment({
    required String fileName,
    required List<int> bytes,
  }) async => SupportJson.attachment(
    ApiEnvelope.data(
      await _api.post<dynamic>(
        ApiEndpoints.supportAttachments,
        data: FormData.fromMap({
          'file': MultipartFile.fromBytes(
            bytes,
            filename: fileName,
            contentType: VerificationRemoteRepository.mediaTypeFor(fileName),
          ),
        }),
      ),
    ),
  );

  @override
  Future<SupportMessage> reply(
    String ticketId, {
    required String body,
    List<String> attachmentIds = const [],
  }) async => SupportJson.message(
    ApiEnvelope.data(
      await _api.post<dynamic>(
        ApiEndpoints.mySupportTicketMessages(ticketId),
        data: {
          'body': body.trim(),
          if (attachmentIds.isNotEmpty) 'attachment_upload_ids': attachmentIds,
        },
      ),
    ),
  );

  @override
  Future<SupportTicket> rate(
    String ticketId, {
    required SupportRating rating,
    String? comment,
  }) async {
    final note = comment?.trim();
    return SupportJson.ticket(
      ApiEnvelope.data(
        await _api.post<dynamic>(
          ApiEndpoints.mySupportTicketRating(ticketId),
          data: {
            'rating': rating.wireValue,
            'comment': note == null || note.isEmpty ? null : note,
          },
        ),
      ),
    );
  }
}

/// In-memory requests for the mock build. The support team never answers
/// here, except on the sample requests.
class SupportMockRepository implements SupportRepository {
  SupportMockRepository({
    required this.language,
    required this.latency,
    required this.userName,
  });

  final String Function() language;
  final Duration latency;
  final String Function() userName;

  late final List<_MockTicket> _tickets = _seed();
  final Map<String, SupportAttachment> _uploads = {};
  var _nextNumber = 1043;

  static const _conflict = ApiException(
    type: ApiErrorType.conflict,
    statusCode: 409,
    code: 'INVALID_TRANSITION',
  );

  Future<void> _wait() => Future<void>.delayed(latency);

  _MockTicket _find(String id) => _tickets.firstWhere(
    (t) => t.id == id,
    orElse: () =>
        throw const ApiException(type: ApiErrorType.notFound, statusCode: 404),
  );

  @override
  Future<Paginated<SupportTicket>> getTickets(PageRequest request) async {
    await _wait();
    final sorted = [..._tickets]
      ..sort((a, b) => b.lastMessageAt.compareTo(a.lastMessageAt));
    return Paginated.slice([for (final t in sorted) t.ticket], request);
  }

  @override
  Future<SupportTicketDetail> getTicket(String id) async {
    await _wait();
    return _find(id).detail(language());
  }

  @override
  Future<SupportTicketDetail> open({
    required String subject,
    required SupportCategory category,
    required String message,
    List<String> attachmentIds = const [],
  }) async {
    await _wait();
    final now = DateTime.now();
    final ticket = _MockTicket(
      id: 'st-${_nextNumber + 1}',
      number: ++_nextNumber,
      subject: subject.trim(),
      category: category,
      status: SupportTicketStatus.open,
      createdAt: now,
      messages: [
        _MockMessage.mine('m-$_nextNumber-1', userName(), message.trim(), now, [
          for (final id in attachmentIds) ?_uploads.remove(id),
        ]),
      ],
    );
    _tickets.add(ticket);
    return ticket.detail(language());
  }

  @override
  Future<SupportAttachment> uploadAttachment({
    required String fileName,
    required List<int> bytes,
  }) async {
    await _wait();
    if (bytes.length > SupportRules.maxFileBytes) {
      throw const ApiException(
        type: ApiErrorType.fileTooLarge,
        statusCode: 413,
        code: 'FILE_TOO_LARGE',
      );
    }
    final id = 'up-${_uploads.length + 1}-${DateTime.now().microsecond}';
    return _uploads[id] = SupportAttachment(
      id: id,
      name: fileName,
      mime: VerificationRemoteRepository.mediaTypeFor(fileName).toString(),
      size: bytes.length,
      url: 'https://backofhouse.space/files/$id',
    );
  }

  @override
  Future<SupportMessage> reply(
    String ticketId, {
    required String body,
    List<String> attachmentIds = const [],
  }) async {
    await _wait();
    final ticket = _find(ticketId);
    if (!ticket.status.canReply) throw _conflict;
    final message = _MockMessage.mine(
      'm-${ticket.number}-${ticket.messages.length + 1}',
      userName(),
      body.trim(),
      DateTime.now(),
      [for (final id in attachmentIds) ?_uploads.remove(id)],
    );
    ticket
      ..messages.add(message)
      ..status = SupportTicketStatus.open;
    return message.of(language());
  }

  @override
  Future<SupportTicket> rate(
    String ticketId, {
    required SupportRating rating,
    String? comment,
  }) async {
    await _wait();
    final ticket = _find(ticketId);
    if (!ticket.ticket.canRate) throw _conflict;
    ticket.rating = rating;
    return ticket.ticket;
  }
}

class _MockMessage {
  _MockMessage(
    this.id,
    this.fromMe,
    this.author,
    this.body,
    this.createdAt,
    this.attachments,
  );

  _MockMessage.mine(
    String id,
    String author,
    String body,
    DateTime createdAt,
    List<SupportAttachment> attachments,
  ) : this(
        id,
        true,
        MockText(author, author),
        MockText(body, body),
        createdAt,
        attachments,
      );

  final String id;
  final bool fromMe;
  final MockText author;
  final MockText body;
  final DateTime createdAt;
  final List<SupportAttachment> attachments;

  SupportMessage of(String lang) => SupportMessage(
    id: id,
    fromMe: fromMe,
    authorName: author.of(lang),
    body: body.of(lang),
    createdAt: createdAt,
    attachments: attachments,
  );
}

class _MockTicket {
  _MockTicket({
    required this.id,
    required this.number,
    required this.subject,
    required this.category,
    required this.status,
    required this.createdAt,
    required this.messages,
  });

  final String id;
  final int number;
  final String subject;
  final SupportCategory category;
  SupportTicketStatus status;
  final DateTime createdAt;
  final List<_MockMessage> messages;
  SupportRating? rating;

  DateTime get lastMessageAt => messages.last.createdAt;

  SupportTicket get ticket => SupportTicket(
    id: id,
    number: number,
    subject: subject,
    category: category,
    status: status,
    createdAt: createdAt,
    lastMessageAt: lastMessageAt,
    rating: rating,
    canRate:
        rating == null &&
        (status == SupportTicketStatus.solved ||
            status == SupportTicketStatus.closed),
  );

  SupportTicketDetail detail(String lang) => SupportTicketDetail(
    ticket: ticket,
    messages: [for (final m in messages) m.of(lang)],
  );
}

const _team = MockText('Back of House', 'Back of House');

List<_MockTicket> _seed() {
  final now = DateTime.now();
  const me = MockText('You', 'أنت');
  return [
    _MockTicket(
      id: 'st-1042',
      number: 1042,
      subject: 'Points for the rigging workshop are missing',
      category: SupportCategory.points,
      status: SupportTicketStatus.waitingOnMember,
      createdAt: now.subtract(const Duration(days: 1, hours: 3)),
      messages: [
        _MockMessage(
          'm-1042-1',
          true,
          me,
          const MockText(
            'I attended the Rigging Safety Briefing last week but the points never arrived.',
            'حضرت جلسة سلامة التعليق الأسبوع الماضي لكن النقاط لم تصل.',
          ),
          now.subtract(const Duration(days: 1, hours: 3)),
          const [],
        ),
        _MockMessage(
          'm-1042-2',
          false,
          _team,
          const MockText(
            'Thanks for letting us know. Could you share the email you registered with for the briefing?',
            'شكرًا لإبلاغنا. هل يمكنك مشاركة البريد الإلكتروني الذي سجّلت به في الجلسة؟',
          ),
          now.subtract(const Duration(hours: 20)),
          const [],
        ),
      ],
    ),
    _MockTicket(
      id: 'st-1031',
      number: 1031,
      subject: 'Change the phone number on my account',
      category: SupportCategory.account,
      status: SupportTicketStatus.solved,
      createdAt: now.subtract(const Duration(days: 9)),
      messages: [
        _MockMessage(
          'm-1031-1',
          true,
          me,
          const MockText(
            'I have a new phone number and cannot change it from the app.',
            'لدي رقم جوال جديد ولا أستطيع تغييره من التطبيق.',
          ),
          now.subtract(const Duration(days: 9)),
          const [],
        ),
        _MockMessage(
          'm-1031-2',
          false,
          _team,
          const MockText(
            'Done: your account now uses the new number. Sign in with a code sent to it next time.',
            'تم: حسابك يستخدم الرقم الجديد الآن. سجّل الدخول برمز يصل إليه في المرة القادمة.',
          ),
          now.subtract(const Duration(days: 8, hours: 20)),
          const [],
        ),
      ],
    ),
  ];
}

final supportRepositoryProvider = Provider<SupportRepository>((ref) {
  if (AppConfig.useMockData) {
    return SupportMockRepository(
      language: () => ref.read(contentLanguageProvider),
      latency: ref.watch(mockLatencyProvider),
      userName: () => ref.read(authControllerProvider).value?.fullName ?? '',
    );
  }
  // Per account: another member signing in never sees these requests.
  ref.watch(authControllerProvider.select((s) => s.value?.id));
  return SupportRemoteRepository(ref.watch(apiClientProvider));
});
