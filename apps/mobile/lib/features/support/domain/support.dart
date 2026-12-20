import 'package:flutter/foundation.dart';

import '../../../core/utils/paginated.dart';

/// What a support request is about (contracts/app `SupportTicketCategory`).
enum SupportCategory {
  points('POINTS'),
  account('ACCOUNT'),
  verification('VERIFICATION'),
  company('COMPANY'),
  other('OTHER');

  const SupportCategory(this.wireValue);

  final String wireValue;

  static SupportCategory fromWire(String? value) => values.firstWhere(
    (c) => c.wireValue == value,
    orElse: () => SupportCategory.other,
  );
}

/// Where a request stands. Back Of House moves it; a member's reply opens a
/// waiting or solved request again.
enum SupportTicketStatus {
  open('OPEN'),

  /// Support replied and waits for the member.
  waitingOnMember('WAITING_ON_MEMBER'),
  solved('SOLVED'),

  /// Final: replying is refused; the member opens a new request instead.
  closed('CLOSED');

  const SupportTicketStatus(this.wireValue);

  final String wireValue;

  static SupportTicketStatus fromWire(String? value) => values.firstWhere(
    (s) => s.wireValue == value,
    orElse: () => SupportTicketStatus.open,
  );

  bool get canReply => this != closed;
}

enum SupportRating {
  good('GOOD'),
  bad('BAD');

  const SupportRating(this.wireValue);

  final String wireValue;

  static SupportRating? fromWire(String? value) {
    for (final r in values) {
      if (r.wireValue == value) return r;
    }
    return null;
  }
}

/// A file on a support message. [url] is short-lived and signed.
@immutable
class SupportAttachment {
  const SupportAttachment({
    required this.id,
    required this.name,
    required this.mime,
    required this.size,
    required this.url,
  });

  final String id;
  final String name;
  final String mime;

  /// Bytes.
  final int size;
  final String url;
}

@immutable
class SupportMessage {
  const SupportMessage({
    required this.id,
    required this.fromMe,
    required this.authorName,
    required this.body,
    required this.createdAt,
    this.attachments = const [],
  });

  final String id;

  /// False for the support team.
  final bool fromMe;
  final String authorName;
  final String body;
  final List<SupportAttachment> attachments;
  final DateTime createdAt;
}

@immutable
class SupportTicket {
  const SupportTicket({
    required this.id,
    required this.number,
    required this.subject,
    required this.category,
    required this.status,
    required this.createdAt,
    required this.lastMessageAt,
    this.rating,
    this.canRate = false,
  });

  final String id;

  /// Shown as #1001.
  final int number;
  final String subject;
  final SupportCategory category;
  final SupportTicketStatus status;
  final DateTime createdAt;
  final DateTime lastMessageAt;
  final SupportRating? rating;

  /// Solved or closed and not rated yet.
  final bool canRate;
}

/// A ticket with its conversation, oldest message first. Internal staff
/// notes never reach the app.
@immutable
class SupportTicketDetail {
  const SupportTicketDetail({required this.ticket, required this.messages});

  final SupportTicket ticket;
  final List<SupportMessage> messages;
}

/// Limits from contracts/app `/support/*`.
abstract final class SupportRules {
  static const subjectMaxLength = 150;
  static const messageMaxLength = 5000;
  static const ratingCommentMaxLength = 1000;
  static const maxAttachments = 3;
  static const maxFileBytes = 10 * 1024 * 1024;
  static const fileExtensions = ['pdf', 'jpg', 'jpeg', 'png'];
}

abstract interface class SupportRepository {
  /// The member's requests (a company's are shared by its team), latest
  /// activity first.
  Future<Paginated<SupportTicket>> getTickets(PageRequest request);

  Future<SupportTicketDetail> getTicket(String id);

  /// Opens a request with its first message.
  Future<SupportTicketDetail> open({
    required String subject,
    required SupportCategory category,
    required String message,
    List<String> attachmentIds = const [],
  });

  /// Uploads a file to send with a new request or a reply within a day.
  Future<SupportAttachment> uploadAttachment({
    required String fileName,
    required List<int> bytes,
  });

  Future<SupportMessage> reply(
    String ticketId, {
    required String body,
    List<String> attachmentIds = const [],
  });

  /// Once, after the request is solved or closed.
  Future<SupportTicket> rate(
    String ticketId, {
    required SupportRating rating,
    String? comment,
  });
}
