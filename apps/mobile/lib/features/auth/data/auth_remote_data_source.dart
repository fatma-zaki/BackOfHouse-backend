import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_exception.dart';
import '../domain/account_details.dart';
import '../domain/app_user.dart';
import 'auth_data_source.dart';

/// Auth over the app API (`contracts/app/openapi.yaml`, tag Auth).
///
/// Token refresh is not here: `TokenRefresher` handles it transparently
/// when any request comes back 401.
class AuthRemoteDataSource implements AuthDataSource {
  const AuthRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<AuthSession> login({
    required String email,
    required String password,
    required bool rememberMe,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      ApiEndpoints.login,
      skipAuth: true,
      data: {
        'email': email.trim(),
        'password': password,
        'remember_me': rememberMe,
      },
    );
    return _parseSession(data);
  }

  @override
  Future<AuthSession> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required AccountDetails account,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      ApiEndpoints.register,
      skipAuth: true,
      data: {
        'full_name': fullName.trim(),
        'email': email.trim(),
        'phone': phone.trim(),
        'password': password,
        ...account.toJson(),
      },
    );
    return _parseSession(data);
  }

  @override
  Future<void> requestPhoneCode(String phone) {
    return _api.post<dynamic>(
      ApiEndpoints.phoneCode,
      skipAuth: true,
      data: {'phone': phone},
    );
  }

  @override
  Future<AuthSession> verifyPhoneCode({
    required String phone,
    required String code,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      ApiEndpoints.phoneVerify,
      skipAuth: true,
      data: {'phone': phone, 'code': code},
    );
    return _parseSession(data);
  }

  @override
  Future<AppUser> currentUser() async {
    final data = await _api.get<Map<String, dynamic>>(ApiEndpoints.me);
    return AppUser.fromJson(_data(data));
  }

  @override
  Future<void> requestPasswordReset(String email) {
    return _api.post<dynamic>(
      ApiEndpoints.forgotPassword,
      skipAuth: true,
      data: {'email': email.trim()},
    );
  }

  @override
  Future<void> logout() => _api.post<dynamic>(ApiEndpoints.logout);

  /// `{ "data": Session }` (contracts/app/openapi.yaml → `Session`).
  AuthSession _parseSession(Map<String, dynamic> body) {
    final session = _data(body);
    final user = session['user'];
    final accessToken = session['access_token'];
    if (user is! Map<String, dynamic> ||
        accessToken is! String ||
        accessToken.isEmpty) {
      throw const ApiException(
        type: ApiErrorType.unknown,
        serverMessage: 'Malformed session response',
      );
    }
    return AuthSession(
      user: AppUser.fromJson(user),
      accessToken: accessToken,
      refreshToken: session['refresh_token'] as String?,
    );
  }

  /// Single resources come wrapped as `{ "data": {...} }`.
  Map<String, dynamic> _data(Map<String, dynamic> body) {
    final data = body['data'];
    if (data is Map<String, dynamic>) return data;
    throw const ApiException(
      type: ApiErrorType.unknown,
      serverMessage: 'Response is missing its data envelope',
    );
  }
}
