import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/data_request_data.dart';
import '../../domain/data_request.dart';

/// The member's data requests, newest first.
class DataRequestsController extends AsyncNotifier<List<DataRequest>> {
  @override
  Future<List<DataRequest>> build() =>
      ref.watch(dataRequestRepositoryProvider).getRequests();

  /// Makes the request and puts it at the top of the list.
  Future<DataRequest> submit(DataRequestType type) async {
    final created = await ref.read(dataRequestRepositoryProvider).request(type);
    final current = state.value ?? const <DataRequest>[];
    state = AsyncData([created, ...current]);
    return created;
  }
}

final dataRequestsProvider =
    AsyncNotifierProvider.autoDispose<
      DataRequestsController,
      List<DataRequest>
    >(DataRequestsController.new);
