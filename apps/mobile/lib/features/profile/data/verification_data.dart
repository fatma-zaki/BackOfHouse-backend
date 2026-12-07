import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';

import '../../../core/data/mock_support.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../domain/verification.dart';

/// In-memory verification request. Files are not kept — only their names —
/// and nothing here ever marks the member verified.
class VerificationMockRepository implements VerificationRepository {
  VerificationMockRepository({required this.latency});

  final Duration latency;
  VerificationRequest _request = const VerificationRequest();

  static const _invalid = ApiException(
    type: ApiErrorType.validation,
    statusCode: 422,
  );

  @override
  Future<VerificationRequest> getMyRequest() async {
    await Future<void>.delayed(latency);
    return _request;
  }

  @override
  Future<VerificationRequest> upload(
    VerificationDocument document, {
    required String fileName,
    required List<int> bytes,
  }) async {
    await Future<void>.delayed(latency);
    if (_request.status != VerificationRequestStatus.draft) throw _invalid;
    _request = VerificationRequest(
      status: _request.status,
      files: {..._request.files, document: fileName},
    );
    return _request;
  }

  @override
  Future<VerificationRequest> submit() async {
    await Future<void>.delayed(latency);
    if (!_request.canSubmit) throw _invalid;
    _request = VerificationRequest(
      status: VerificationRequestStatus.inReview,
      files: _request.files,
    );
    return _request;
  }
}

/// The verification request over the app API (`/me/verification`). The
/// document upload is the only file upload in the app: PDF, JPEG or PNG up
/// to 10 MB, one per document type (uploading again replaces it).
class VerificationRemoteRepository implements VerificationRepository {
  const VerificationRemoteRepository(this._api);

  final ApiClient _api;

  @override
  Future<VerificationRequest> getMyRequest() async =>
      _parse(await _api.get<dynamic>(ApiEndpoints.myVerification));

  @override
  Future<VerificationRequest> upload(
    VerificationDocument document, {
    required String fileName,
    required List<int> bytes,
  }) async => _parse(
    await _api.post<dynamic>(
      ApiEndpoints.myVerificationDocuments,
      data: FormData.fromMap({
        'document': document.wireValue,
        'file': MultipartFile.fromBytes(
          bytes,
          filename: fileName,
          contentType: mediaTypeFor(fileName),
        ),
      }),
    ),
  );

  @override
  Future<VerificationRequest> submit() async =>
      _parse(await _api.post<dynamic>(ApiEndpoints.myVerificationSubmit));

  /// The backend accepts PDF, JPEG and PNG; anything else is sent as-is
  /// and refused there.
  static DioMediaType mediaTypeFor(String fileName) =>
      switch (fileName.split('.').last.toLowerCase()) {
        'pdf' => DioMediaType('application', 'pdf'),
        'jpg' || 'jpeg' => DioMediaType('image', 'jpeg'),
        'png' => DioMediaType('image', 'png'),
        _ => DioMediaType('application', 'octet-stream'),
      };

  static VerificationRequest _parse(Object? body) {
    final json = ApiEnvelope.data(body);
    final files = json['files'];
    return VerificationRequest(
      status: VerificationRequestStatus.fromWire(json['status'] as String?),
      files: {
        if (files is Map)
          for (final MapEntry(:key, :value) in files.entries)
            ?VerificationDocument.fromWire(key as String?): value.toString(),
      },
    );
  }
}

final verificationRepositoryProvider = Provider<VerificationRepository>((ref) {
  if (AppConfig.useMockData) {
    return VerificationMockRepository(latency: ref.watch(mockLatencyProvider));
  }
  // Per account: another member signing in never sees this request.
  ref.watch(authControllerProvider.select((s) => s.value?.id));
  return VerificationRemoteRepository(ref.watch(apiClientProvider));
});

final myVerificationRequestProvider =
    FutureProvider.autoDispose<VerificationRequest>(
      (ref) => ref.watch(verificationRepositoryProvider).getMyRequest(),
    );
