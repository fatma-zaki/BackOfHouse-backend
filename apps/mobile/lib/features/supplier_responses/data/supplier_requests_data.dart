import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../../companies/data/company_json.dart';
import '../../companies/data/company_workspace_mock.dart';
import '../../companies/domain/company.dart';
import '../../opportunities/data/opportunity_json.dart';
import '../../opportunities/domain/opportunity.dart';
import '../domain/supplier_response.dart';

abstract interface class SupplierRequestsDataSource {
  Future<List<Opportunity>> getInvitedRequests();
  Future<Opportunity> getRequest(String id);
  Future<List<SupplierResponse>> getMyResponses();
  Future<SupplierResponse> submitResponse(SupplierResponseDraft draft);
  Future<List<SupplierResponse>> getResponsesToMyRequest(String requestId);
  Future<SupplierResponse> getResponse(String id);
  Future<SupplierResponse> updateResponseStatus(
    String id,
    SupplierResponseStatus to,
  );
}

class SupplierRequestsRepositoryImpl implements SupplierRequestsRepository {
  const SupplierRequestsRepositoryImpl(this._source);

  final SupplierRequestsDataSource _source;

  @override
  Future<List<Opportunity>> getInvitedRequests() =>
      _source.getInvitedRequests();

  @override
  Future<Opportunity> getRequest(String id) => _source.getRequest(id);

  @override
  Future<List<SupplierResponse>> getMyResponses() => _source.getMyResponses();

  @override
  Future<SupplierResponse> submitResponse(SupplierResponseDraft draft) =>
      _source.submitResponse(draft);

  @override
  Future<List<SupplierResponse>> getResponsesToMyRequest(String requestId) =>
      _source.getResponsesToMyRequest(requestId);

  @override
  Future<SupplierResponse> getResponse(String id) => _source.getResponse(id);

  @override
  Future<SupplierResponse> updateResponseStatus(
    String id,
    SupplierResponseStatus to,
  ) => _source.updateResponseStatus(id, to);
}

/// Mapping from the app API's `SupplierResponse` and to
/// `SupplierResponseCreate`.
abstract final class SupplierResponseJson {
  static SupplierResponse response(Map<String, dynamic> json) =>
      SupplierResponse(
        id: json['id']?.toString() ?? '',
        requestId: json['request_id']?.toString() ?? '',
        requestTitle: _string(json['request_title']),
        buyer: CompanySummary.fromJson(_map(json['buyer'])),
        responder: CompanySummary.fromJson(_map(json['responder'])),
        message: _string(json['message']),
        status: SupplierResponseStatus.fromWire(json['status'] as String?),
        submittedAt: _dateTime(json['submitted_at']),
        updatedAt: _dateTime(json['updated_at']),
        proposedPrice: _optional(json['proposed_price']),
        setupTime: _optional(json['setup_time']),
        projects: [
          if (json['projects'] case final List<dynamic> projects)
            for (final p in projects.whereType<Map<String, dynamic>>())
              CompanyJson.project(p),
        ],
      );

  /// Blank optional fields are sent as null.
  static Map<String, Object?> create(SupplierResponseDraft d) => {
    'request_id': d.requestId,
    'message': d.message.trim(),
    'proposed_price': _blankToNull(d.proposedPrice),
    'setup_time': _blankToNull(d.setupTime),
    'project_ids': d.projectIds,
  };

  static String? _blankToNull(String? value) =>
      (value?.trim().isEmpty ?? true) ? null : value!.trim();

  static Map<String, dynamic> _map(Object? value) =>
      value is Map ? value.cast<String, dynamic>() : const {};

  static DateTime _dateTime(Object? value) =>
      (value is String ? DateTime.tryParse(value)?.toLocal() : null) ??
      DateTime.now();

  static String _string(Object? value) => value is String ? value : '';

  static String? _optional(Object? value) =>
      value is String && value.trim().isNotEmpty ? value : null;
}

/// Supplier requests and responses between companies over the app API.
/// The backend checks who may see, respond and decide, and settles a
/// request when the buyer selects a response.
class SupplierRequestsRemoteDataSource implements SupplierRequestsDataSource {
  const SupplierRequestsRemoteDataSource(this._api);

  final ApiClient _api;

  SupplierResponse _one(Object? body) =>
      SupplierResponseJson.response(ApiEnvelope.data(body));

  @override
  Future<List<Opportunity>> getInvitedRequests() async => ApiEnvelope.list(
    await _api.get<dynamic>(ApiEndpoints.invitedSupplierRequests),
    OpportunityJson.opportunity,
  );

  @override
  Future<Opportunity> getRequest(String id) async => OpportunityJson.opportunity(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.supplierRequest(id))),
  );

  @override
  Future<List<SupplierResponse>> getMyResponses() async => ApiEnvelope.list(
    await _api.get<dynamic>(ApiEndpoints.supplierResponses),
    SupplierResponseJson.response,
  );

  @override
  Future<SupplierResponse> submitResponse(SupplierResponseDraft draft) async =>
      _one(
        await _api.post<dynamic>(
          ApiEndpoints.supplierResponses,
          data: SupplierResponseJson.create(draft),
        ),
      );

  @override
  Future<List<SupplierResponse>> getResponsesToMyRequest(
    String requestId,
  ) async => ApiEnvelope.list(
    await _api.get<dynamic>(ApiEndpoints.supplierRequestResponses(requestId)),
    SupplierResponseJson.response,
  );

  @override
  Future<SupplierResponse> getResponse(String id) async =>
      _one(await _api.get<dynamic>(ApiEndpoints.supplierResponse(id)));

  @override
  Future<SupplierResponse> updateResponseStatus(
    String id,
    SupplierResponseStatus to,
  ) async => _one(
    await _api.post<dynamic>(
      ApiEndpoints.supplierResponseStatus(id),
      data: {'status': to.wireValue},
    ),
  );
}

final supplierRequestsDataSourceProvider = Provider<SupplierRequestsDataSource>((
  ref,
) {
  if (AppConfig.useMockData) return ref.watch(companyWorkspaceMockProvider);
  // Rebuilt when another company signs in, so nothing cached carries over.
  ref.watch(
    authControllerProvider.select((s) => s.value?.membership?.company.id),
  );
  return SupplierRequestsRemoteDataSource(ref.watch(apiClientProvider));
});

final supplierRequestsRepositoryProvider = Provider<SupplierRequestsRepository>(
  (ref) => SupplierRequestsRepositoryImpl(
    ref.watch(supplierRequestsDataSourceProvider),
  ),
);
