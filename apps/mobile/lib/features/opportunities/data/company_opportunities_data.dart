import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../../companies/data/company_workspace_mock.dart';
import '../domain/opportunity.dart';
import 'opportunity_json.dart';

abstract interface class CompanyOpportunitiesDataSource {
  Future<List<Opportunity>> getMyOpportunities();
  Future<Opportunity> getMyOpportunity(String id);
  Future<Opportunity> createDraft(OpportunityDraft draft);
  Future<Opportunity> updateDraft(String id, OpportunityDraft draft);
  Future<Opportunity> submitForReview(String id);
  Future<Opportunity> returnToDraft(String id);
  Future<Opportunity> close(String id);
  Future<Opportunity> startRevision(String id);
  Future<Opportunity> updateRevision(String id, OpportunityDraft draft);
  Future<Opportunity> submitRevisionForReview(String id);
}

class CompanyOpportunitiesRepositoryImpl
    implements CompanyOpportunitiesRepository {
  const CompanyOpportunitiesRepositoryImpl(this._source);

  final CompanyOpportunitiesDataSource _source;

  @override
  Future<List<Opportunity>> getMyOpportunities() =>
      _source.getMyOpportunities();

  @override
  Future<Opportunity> getMyOpportunity(String id) =>
      _source.getMyOpportunity(id);

  @override
  Future<Opportunity> createDraft(OpportunityDraft draft) =>
      _source.createDraft(draft);

  @override
  Future<Opportunity> updateDraft(String id, OpportunityDraft draft) =>
      _source.updateDraft(id, draft);

  @override
  Future<Opportunity> submitForReview(String id) => _source.submitForReview(id);

  @override
  Future<Opportunity> returnToDraft(String id) => _source.returnToDraft(id);

  @override
  Future<Opportunity> close(String id) => _source.close(id);

  @override
  Future<Opportunity> startRevision(String id) => _source.startRevision(id);

  @override
  Future<Opportunity> updateRevision(String id, OpportunityDraft draft) =>
      _source.updateRevision(id, draft);

  @override
  Future<Opportunity> submitRevisionForReview(String id) =>
      _source.submitRevisionForReview(id);
}

/// The signed-in company's own listings over the app API
/// (`/company/opportunities`). The backend owns the lifecycle and the
/// validation on submit; each call returns the listing as it now stands.
class CompanyOpportunitiesRemoteDataSource
    implements CompanyOpportunitiesDataSource {
  const CompanyOpportunitiesRemoteDataSource(this._api);

  final ApiClient _api;

  Opportunity _one(Object? body) =>
      OpportunityJson.opportunity(ApiEnvelope.data(body));

  @override
  Future<List<Opportunity>> getMyOpportunities() async => ApiEnvelope.list(
    await _api.get<dynamic>(ApiEndpoints.myOpportunities),
    OpportunityJson.opportunity,
  );

  @override
  Future<Opportunity> getMyOpportunity(String id) async =>
      _one(await _api.get<dynamic>(ApiEndpoints.myOpportunity(id)));

  @override
  Future<Opportunity> createDraft(OpportunityDraft draft) async => _one(
    await _api.post<dynamic>(
      ApiEndpoints.myOpportunities,
      data: OpportunityJson.input(draft),
    ),
  );

  @override
  Future<Opportunity> updateDraft(String id, OpportunityDraft draft) async =>
      _one(
        await _api.patch<dynamic>(
          ApiEndpoints.myOpportunity(id),
          data: OpportunityJson.input(draft),
        ),
      );

  @override
  Future<Opportunity> submitForReview(String id) async =>
      _one(await _api.post<dynamic>(ApiEndpoints.myOpportunitySubmit(id)));

  @override
  Future<Opportunity> returnToDraft(String id) async => _one(
    await _api.post<dynamic>(ApiEndpoints.myOpportunityReturnToDraft(id)),
  );

  @override
  Future<Opportunity> close(String id) async =>
      _one(await _api.post<dynamic>(ApiEndpoints.myOpportunityClose(id)));

  @override
  Future<Opportunity> startRevision(String id) async =>
      _one(await _api.post<dynamic>(ApiEndpoints.myOpportunityRevision(id)));

  @override
  Future<Opportunity> updateRevision(String id, OpportunityDraft draft) async =>
      _one(
        await _api.patch<dynamic>(
          ApiEndpoints.myOpportunityRevision(id),
          data: OpportunityJson.input(draft),
        ),
      );

  @override
  Future<Opportunity> submitRevisionForReview(String id) async => _one(
    await _api.post<dynamic>(ApiEndpoints.myOpportunityRevisionSubmit(id)),
  );
}

final companyOpportunitiesDataSourceProvider =
    Provider<CompanyOpportunitiesDataSource>((ref) {
      if (AppConfig.useMockData) return ref.watch(companyWorkspaceMockProvider);
      // Rebuilt when another company signs in, so nothing cached carries over.
      ref.watch(
        authControllerProvider.select((s) => s.value?.membership?.company.id),
      );
      return CompanyOpportunitiesRemoteDataSource(ref.watch(apiClientProvider));
    });

final companyOpportunitiesRepositoryProvider =
    Provider<CompanyOpportunitiesRepository>(
      (ref) => CompanyOpportunitiesRepositoryImpl(
        ref.watch(companyOpportunitiesDataSourceProvider),
      ),
    );
