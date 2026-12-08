import 'package:dio/dio.dart';

/// What kind of failure occurred. The UI turns this into localized copy via
/// `AppLocalizations.error`, so this layer never holds user-facing strings.
enum ApiErrorType {
  timeout,
  noConnection,
  badCertificate,
  cancelled,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  validation,
  tooManyRequests,
  server,
  invalidCredentials,

  /// A one-time sign-in code was wrong or expired.
  invalidCode,

  /// Sign up: the email already has an account.
  emailTaken,

  /// Sign up: the phone number already has an account.
  phoneTaken,

  /// The action conflicts with the resource's current state (409).
  conflict,

  /// An upload is over the size limit (413).
  fileTooLarge,
  insufficientPoints,

  /// Redeem: the member's points level is below the reward's.
  levelTooLow,

  /// Redeem: none of the reward is left.
  outOfStock,

  /// Redeem: the reward is not available ("Coming soon").
  rewardUnavailable,

  /// Apply: an earlier application to the listing blocks a new one.
  alreadyApplied,

  /// Event registration: no seat is left.
  eventFull,

  /// Supplier request: this company has already responded.
  alreadyResponded,

  /// Apply: the listing is not open to this applicant.
  notEligible,

  /// Company: jobs are submitted for review by verified companies only.
  companyNotVerified,
  unknown,
}

/// A data-layer failure, normalised from whichever source produced it.
class ApiException implements Exception {
  const ApiException({
    required this.type,
    this.statusCode,
    this.code,
    this.serverMessage,
    this.errors = const {},
  });

  final ApiErrorType type;
  final int? statusCode;

  /// The backend's error code (`contracts/app/openapi.yaml` → `ErrorCode`),
  /// e.g. `INVALID_CREDENTIALS`. Null for transport failures.
  final String? code;

  /// Raw message from the backend, for logging. Not localized — do not show.
  final String? serverMessage;

  /// Field-level validation errors keyed by field name.
  final Map<String, List<String>> errors;

  bool get isUnauthorized => type == ApiErrorType.unauthorized;

  /// The request never got an answer: no network, or it timed out.
  bool get isOffline =>
      type == ApiErrorType.noConnection || type == ApiErrorType.timeout;

  factory ApiException.fromDio(DioException e) {
    final status = e.response?.statusCode;
    final code = _codeFromResponse(e.response);

    final type = switch (e.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.sendTimeout ||
      DioExceptionType.receiveTimeout ||
      DioExceptionType.transformTimeout => ApiErrorType.timeout,
      DioExceptionType.connectionError => ApiErrorType.noConnection,
      DioExceptionType.badCertificate => ApiErrorType.badCertificate,
      DioExceptionType.cancel => ApiErrorType.cancelled,
      DioExceptionType.badResponse =>
        _typeFromCode(code) ?? _typeFromStatus(status),
      DioExceptionType.unknown => ApiErrorType.unknown,
    };

    return ApiException(
      type: type,
      statusCode: status,
      code: code,
      serverMessage: _messageFromResponse(e.response),
      errors: _errorsFromResponse(e.response),
    );
  }

  /// The error code says more than the status: a 401 on sign in is
  /// `INVALID_CREDENTIALS`, not an expired session.
  static ApiErrorType? _typeFromCode(String? code) => switch (code) {
    'INVALID_CREDENTIALS' => ApiErrorType.invalidCredentials,
    'INVALID_CODE' => ApiErrorType.invalidCode,
    'EMAIL_TAKEN' => ApiErrorType.emailTaken,
    'PHONE_TAKEN' => ApiErrorType.phoneTaken,
    'INSUFFICIENT_POINTS' => ApiErrorType.insufficientPoints,
    'VALIDATION_FAILED' => ApiErrorType.validation,
    'RATE_LIMITED' => ApiErrorType.tooManyRequests,
    'FILE_TOO_LARGE' || 'PAYLOAD_TOO_LARGE' => ApiErrorType.fileTooLarge,
    'UNAUTHENTICATED' => ApiErrorType.unauthorized,
    'ALREADY_APPLIED' => ApiErrorType.alreadyApplied,
    'NOT_ELIGIBLE' => ApiErrorType.notEligible,
    'ALREADY_RESPONDED' => ApiErrorType.alreadyResponded,
    'EVENT_FULL' => ApiErrorType.eventFull,
    'LEVEL_TOO_LOW' => ApiErrorType.levelTooLow,
    'OUT_OF_STOCK' => ApiErrorType.outOfStock,
    'REWARD_UNAVAILABLE' => ApiErrorType.rewardUnavailable,
    'COMPANY_NOT_VERIFIED' => ApiErrorType.companyNotVerified,
    _ => null,
  };

  static ApiErrorType _typeFromStatus(int? status) => switch (status ?? 0) {
    400 => ApiErrorType.badRequest,
    401 => ApiErrorType.unauthorized,
    403 => ApiErrorType.forbidden,
    404 => ApiErrorType.notFound,
    409 => ApiErrorType.conflict,
    413 => ApiErrorType.fileTooLarge,
    422 => ApiErrorType.validation,
    429 => ApiErrorType.tooManyRequests,
    >= 500 => ApiErrorType.server,
    _ => ApiErrorType.unknown,
  };

  static String? _codeFromResponse(Response<dynamic>? response) {
    final data = response?.data;
    if (data is! Map) return null;
    final code = data['code'];
    return code is String && code.isNotEmpty ? code : null;
  }

  static String? _messageFromResponse(Response<dynamic>? response) {
    final data = response?.data;
    if (data is! Map) return null;
    for (final key in const ['message', 'error', 'detail']) {
      final value = data[key];
      if (value is String && value.trim().isNotEmpty) return value;
    }
    return null;
  }

  static Map<String, List<String>> _errorsFromResponse(
    Response<dynamic>? response,
  ) {
    final data = response?.data;
    if (data is! Map) return const {};
    final raw = data['errors'];
    if (raw is! Map) return const {};

    return raw.map(
      (key, value) => MapEntry(key.toString(), switch (value) {
        final List<dynamic> list => list.map((e) => e.toString()).toList(),
        _ => [value.toString()],
      }),
    );
  }

  @override
  String toString() =>
      'ApiException($type, $statusCode, $code): $serverMessage';
}
