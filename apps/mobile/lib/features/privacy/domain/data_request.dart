import 'package:flutter/foundation.dart';

/// What the member asked for (PDPL, contracts/app `DataRequest.type`).
enum DataRequestType {
  /// A copy of everything the platform holds, emailed as a link.
  download('DOWNLOAD'),

  /// Erase the account.
  delete('DELETE');

  const DataRequestType(this.wireValue);

  final String wireValue;

  static DataRequestType fromWire(String? value) =>
      value == 'DELETE' ? delete : download;
}

enum DataRequestStatus {
  queued,
  processing,
  done,
  failed;

  static DataRequestStatus fromWire(String? value) => switch (value) {
    'PROCESSING' => processing,
    'DONE' => done,
    'FAILED' => failed,
    _ => queued,
  };

  /// Still being handled: another request of the same type is refused (409).
  bool get isOpen => this == queued || this == processing;
}

@immutable
class DataRequest {
  const DataRequest({
    required this.id,
    required this.type,
    required this.status,
    required this.createdAt,
    this.completedAt,
    this.expiresAt,
  });

  final String id;
  final DataRequestType type;
  final DataRequestStatus status;
  final DateTime createdAt;
  final DateTime? completedAt;

  /// DOWNLOAD: until when the emailed link works.
  final DateTime? expiresAt;
}

/// The member's requests, newest first, read for the latest of each type.
extension DataRequestList on List<DataRequest> {
  DataRequest? latest(DataRequestType type) {
    for (final request in this) {
      if (request.type == type) return request;
    }
    return null;
  }
}

/// `/me/data-requests`.
abstract interface class DataRequestRepository {
  Future<List<DataRequest>> getRequests();

  /// 409 CONFLICT while one of the same type is still open.
  Future<DataRequest> request(DataRequestType type);
}
