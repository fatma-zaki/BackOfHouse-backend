import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/utils/paginated.dart';
import '../../data/support_data.dart';
import '../../domain/support.dart';

/// The member's requests, latest activity first.
class SupportTicketsController extends PagedNotifier<SupportTicket> {
  @override
  void watchDependencies() => ref.watch(supportRepositoryProvider);

  @override
  Future<Paginated<SupportTicket>> fetchPage(PageRequest request) =>
      ref.read(supportRepositoryProvider).getTickets(request);
}

final supportTicketsProvider =
    AsyncNotifierProvider.autoDispose<
      SupportTicketsController,
      PagedState<SupportTicket>
    >(SupportTicketsController.new);

/// One request and its conversation. Replying and rating update it in
/// place, then refresh the list behind it.
class SupportTicketController extends AsyncNotifier<SupportTicketDetail> {
  SupportTicketController(this.id);

  final String id;

  SupportRepository get _repository => ref.read(supportRepositoryProvider);

  @override
  Future<SupportTicketDetail> build() {
    ref.watch(supportRepositoryProvider);
    return _repository.getTicket(id);
  }

  Future<void> reply(
    String body, {
    List<String> attachmentIds = const [],
  }) async {
    final message = await _repository.reply(
      id,
      body: body,
      attachmentIds: attachmentIds,
    );
    final current = state.value;
    if (current != null) {
      state = AsyncData(
        SupportTicketDetail(
          ticket: current.ticket,
          messages: [...current.messages, message],
        ),
      );
    }
    ref.invalidate(supportTicketsProvider);
    // The server reopens a waiting or solved request: read its new status
    // without a loading flash. The reply is shown either way.
    try {
      state = AsyncData(await _repository.getTicket(id));
    } on Object {
      // Keep the optimistic conversation.
    }
  }

  Future<void> rate(SupportRating rating, {String? comment}) async {
    final ticket = await _repository.rate(id, rating: rating, comment: comment);
    final current = state.value;
    if (current != null) {
      state = AsyncData(
        SupportTicketDetail(ticket: ticket, messages: current.messages),
      );
    }
    ref.invalidate(supportTicketsProvider);
  }
}

final supportTicketProvider = AsyncNotifierProvider.autoDispose
    .family<SupportTicketController, SupportTicketDetail, String>(
      SupportTicketController.new,
    );
