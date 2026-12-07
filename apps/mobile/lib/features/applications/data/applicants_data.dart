import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../../companies/data/company_workspace_mock.dart';
import '../domain/application.dart';
import 'application_json.dart';

abstract interface class ApplicantsDataSource {
  Future<List<ApplicantView>> getApplicants(String opportunityId);
  Future<List<ApplicantView>> getRecentApplicants({int limit = 5});
  Future<ApplicantView> getApplicant(String applicationId);
  Future<ApplicantView> updateStatus(
    String applicationId,
    ApplicationStatus to,
  );
}

class ApplicantsRepositoryImpl implements ApplicantsRepository {
  const ApplicantsRepositoryImpl(this._source);

  final ApplicantsDataSource _source;

  @override
  Future<List<ApplicantView>> getApplicants(String opportunityId) =>
      _source.getApplicants(opportunityId);

  @override
  Future<List<ApplicantView>> getRecentApplicants({int limit = 5}) =>
      _source.getRecentApplicants(limit: limit);

  @override
  Future<ApplicantView> getApplicant(String applicationId) =>
      _source.getApplicant(applicationId);

  @override
  Future<ApplicantView> updateStatus(
    String applicationId,
    ApplicationStatus to,
  ) => _source.updateStatus(applicationId, to);
}

/// Applicants to the signed-in company's listings over the app API. The
/// server applies the status rules, raises the applicant's notification
/// and redacts contact details; the app shows what it receives.
class ApplicantsRemoteDataSource implements ApplicantsDataSource {
  const ApplicantsRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<List<ApplicantView>> getApplicants(String opportunityId) async =>
      ApiEnvelope.list(
        await _api.get<dynamic>(
          ApiEndpoints.myOpportunityApplicants(opportunityId),
        ),
        ApplicationJson.applicantView,
      );

  @override
  Future<List<ApplicantView>> getRecentApplicants({int limit = 5}) async =>
      ApiEnvelope.list(
        await _api.get<dynamic>(
          ApiEndpoints.recentApplicants,
          queryParameters: {'limit': limit},
        ),
        ApplicationJson.applicantView,
      );

  @override
  Future<ApplicantView> getApplicant(String applicationId) async =>
      ApplicationJson.applicantView(
        ApiEnvelope.data(
          await _api.get<dynamic>(ApiEndpoints.applicant(applicationId)),
        ),
      );

  @override
  Future<ApplicantView> updateStatus(
    String applicationId,
    ApplicationStatus to,
  ) async => ApplicationJson.applicantView(
    ApiEnvelope.data(
      await _api.post<dynamic>(
        ApiEndpoints.applicantStatus(applicationId),
        data: {'status': to.wireValue},
      ),
    ),
  );
}

final applicantsDataSourceProvider = Provider<ApplicantsDataSource>((ref) {
  if (AppConfig.useMockData) return ref.watch(companyWorkspaceMockProvider);
  // Rebuilt when another company signs in, so nothing cached carries over.
  ref.watch(
    authControllerProvider.select((s) => s.value?.membership?.company.id),
  );
  return ApplicantsRemoteDataSource(ref.watch(apiClientProvider));
});

final applicantsRepositoryProvider = Provider<ApplicantsRepository>(
  (ref) => ApplicantsRepositoryImpl(ref.watch(applicantsDataSourceProvider)),
);
