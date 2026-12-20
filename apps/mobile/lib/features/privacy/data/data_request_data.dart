import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/data/mock_support.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../domain/data_request.dart';

/// contracts/app `DataRequest`.
abstract final class DataRequestJson {
  static DataRequest request(Map<String, dynamic> json) => DataRequest(
    id: json['id']?.toString() ?? '',
    type: DataRequestType.fromWire(json['type'] as String?),
    status: DataRequestStatus.fromWire(json['status'] as String?),
    createdAt:
        _date(json['created_at']) ?? DateTime.fromMillisecondsSinceEpoch(0),
    completedAt: _date(json['completed_at']),
    expiresAt: _date(json['expires_at']),
  );

  static DateTime? _date(Object? value) =>
      value == null ? null : DateTime.tryParse(value.toString())?.toLocal();
}

class DataRequestRemoteRepository implements DataRequestRepository {
  const DataRequestRemoteRepository(this._api);

  final ApiClient _api;

  @override
  Future<List<DataRequest>> getRequests() async => ApiEnvelope.list(
    await _api.get<dynamic>(ApiEndpoints.myDataRequests),
    DataRequestJson.request,
  );

  @override
  Future<DataRequest> request(DataRequestType type) async =>
      DataRequestJson.request(
        ApiEnvelope.data(
          await _api.post<dynamic>(
            ApiEndpoints.myDataRequests,
            data: {'type': type.wireValue},
          ),
        ),
      );
}

/// In memory: a copy request is ready a moment after it is made; a delete
/// request stays queued (the account would be gone on the server).
class DataRequestMockRepository implements DataRequestRepository {
  DataRequestMockRepository({this.latency = Duration.zero});

  final Duration latency;
  final List<DataRequest> _requests = [];

  @override
  Future<List<DataRequest>> getRequests() async {
    await Future<void>.delayed(latency);
    return [
      for (final r in _requests)
        if (r.type == DataRequestType.download && r.status.isOpen)
          DataRequest(
            id: r.id,
            type: r.type,
            status: DataRequestStatus.done,
            createdAt: r.createdAt,
            completedAt: r.createdAt,
            expiresAt: r.createdAt.add(const Duration(days: 7)),
          )
        else
          r,
    ];
  }

  @override
  Future<DataRequest> request(DataRequestType type) async {
    await Future<void>.delayed(latency);
    if (_requests.any((r) => r.type == type && r.status.isOpen)) {
      throw const ApiException(
        type: ApiErrorType.conflict,
        statusCode: 409,
        code: 'CONFLICT',
      );
    }
    final created = DataRequest(
      id: 'mock-data-request-${_requests.length + 1}',
      type: type,
      status: DataRequestStatus.queued,
      createdAt: DateTime.now(),
    );
    _requests.insert(0, created);
    return created;
  }
}

final dataRequestRepositoryProvider = Provider<DataRequestRepository>((ref) {
  if (AppConfig.useMockData) {
    return DataRequestMockRepository(latency: ref.watch(mockLatencyProvider));
  }
  // Per account: another member signing in never sees these requests.
  ref.watch(authControllerProvider.select((s) => s.value?.id));
  return DataRequestRemoteRepository(ref.watch(apiClientProvider));
});
