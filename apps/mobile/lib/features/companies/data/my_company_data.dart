import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';

import '../../auth/presentation/controllers/auth_controller.dart';
import '../domain/company.dart';
import '../domain/company_membership.dart';
import '../domain/company_project.dart';
import 'company_json.dart';
import 'company_workspace_mock.dart';

abstract interface class MyCompanyDataSource {
  Future<Company> getMyCompany();
  Future<CompanyStats> getStats();
  Future<Company> updateProfile(CompanyProfileDraft draft);
  Future<List<CompanyProject>> getMyProjects();
  Future<CompanyProject> addProject(CompanyProjectDraft draft);
  Future<CompanyProject> updateProject(String id, CompanyProjectDraft draft);
  Future<void> deleteProject(String id);
}

class MyCompanyRepositoryImpl implements MyCompanyRepository {
  const MyCompanyRepositoryImpl(this._source);

  final MyCompanyDataSource _source;

  @override
  Future<Company> getMyCompany() => _source.getMyCompany();

  @override
  Future<CompanyStats> getStats() => _source.getStats();

  @override
  Future<Company> updateProfile(CompanyProfileDraft draft) =>
      _source.updateProfile(draft);

  @override
  Future<List<CompanyProject>> getMyProjects() => _source.getMyProjects();

  @override
  Future<CompanyProject> addProject(CompanyProjectDraft draft) =>
      _source.addProject(draft);

  @override
  Future<CompanyProject> updateProject(String id, CompanyProjectDraft draft) =>
      _source.updateProject(id, draft);

  @override
  Future<void> deleteProject(String id) => _source.deleteProject(id);
}

/// The signed-in account's company membership; `null` for individuals.
final companyMembershipProvider = Provider<CompanyMembership?>(
  (ref) => ref.watch(authControllerProvider.select((s) => s.value?.membership)),
);

/// The signed-in company's workspace over the app API (`/company`,
/// `/company/stats`, `/company/projects`). The backend acts for the
/// caller's own company and checks the membership's permissions.
class MyCompanyRemoteDataSource implements MyCompanyDataSource {
  const MyCompanyRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Company> getMyCompany() async => CompanyJson.company(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.myCompany)),
  );

  @override
  Future<CompanyStats> getStats() async => CompanyJson.stats(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.myCompanyStats)),
  );

  @override
  Future<Company> updateProfile(CompanyProfileDraft draft) async =>
      CompanyJson.company(
        ApiEnvelope.data(
          await _api.patch<dynamic>(
            ApiEndpoints.myCompany,
            data: CompanyJson.profileUpdate(draft),
          ),
        ),
      );

  @override
  Future<List<CompanyProject>> getMyProjects() async => ApiEnvelope.list(
    await _api.get<dynamic>(ApiEndpoints.myCompanyProjects),
    CompanyJson.project,
  );

  @override
  Future<CompanyProject> addProject(CompanyProjectDraft draft) async =>
      CompanyJson.project(
        ApiEnvelope.data(
          await _api.post<dynamic>(
            ApiEndpoints.myCompanyProjects,
            data: CompanyJson.projectInput(draft),
          ),
        ),
      );

  @override
  Future<CompanyProject> updateProject(
    String id,
    CompanyProjectDraft draft,
  ) async => CompanyJson.project(
    ApiEnvelope.data(
      await _api.patch<dynamic>(
        ApiEndpoints.myCompanyProject(id),
        data: CompanyJson.projectInput(draft),
      ),
    ),
  );

  @override
  Future<void> deleteProject(String id) =>
      _api.delete<dynamic>(ApiEndpoints.myCompanyProject(id));
}

final myCompanyDataSourceProvider = Provider<MyCompanyDataSource>((ref) {
  if (AppConfig.useMockData) return ref.watch(companyWorkspaceMockProvider);
  // Rebuilt when another company signs in, so nothing cached carries over.
  ref.watch(
    authControllerProvider.select((s) => s.value?.membership?.company.id),
  );
  return MyCompanyRemoteDataSource(ref.watch(apiClientProvider));
});

final myCompanyRepositoryProvider = Provider<MyCompanyRepository>(
  (ref) => MyCompanyRepositoryImpl(ref.watch(myCompanyDataSourceProvider)),
);
