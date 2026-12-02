import 'package:dio/dio.dart';

import '../storage/token_storage.dart';
import 'api_endpoints.dart';

/// What a refresh attempt came to.
sealed class RefreshOutcome {
  const RefreshOutcome();
}

/// A usable access token, either freshly minted or already rotated by a
/// concurrent request.
final class Refreshed extends RefreshOutcome {
  const Refreshed(this.accessToken);
  final String accessToken;
}

/// The backend refused the refresh token (expired, revoked, account no
/// longer active), or there was none. The session is over.
final class RefreshRejected extends RefreshOutcome {
  const RefreshRejected();
}

/// The refresh call itself failed (offline, timeout, 5xx). The session may
/// still be good, so the caller must not sign the user out.
final class RefreshFailed extends RefreshOutcome {
  const RefreshFailed(this.error);
  final DioException error;
}

/// Exchanges the stored refresh token for a new session (`POST /auth/refresh`).
///
/// The backend rotates refresh tokens, so two refreshes racing with the same
/// token would let the second one fail. Concurrent callers therefore share
/// one in-flight request, and a caller whose 401 came from a token that has
/// since been replaced just reuses the current one.
class TokenRefresher {
  /// [_dio] must be a client without the auth interceptor, so refreshing
  /// never recurses.
  TokenRefresher(this._dio, this._tokens);

  final Dio _dio;
  final TokenStorage _tokens;

  Future<RefreshOutcome>? _inFlight;

  /// [failedAccessToken] is the token the rejected request carried.
  Future<RefreshOutcome> refresh({String? failedAccessToken}) {
    return _inFlight ??= _refresh(failedAccessToken).whenComplete(() {
      _inFlight = null;
    });
  }

  Future<RefreshOutcome> _refresh(String? failedAccessToken) async {
    final current = await _tokens.readAccessToken();
    if (current != null &&
        current.isNotEmpty &&
        failedAccessToken != null &&
        current != failedAccessToken) {
      return Refreshed(current);
    }

    final refreshToken = await _tokens.readRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) {
      return const RefreshRejected();
    }

    try {
      final response = await _dio.post<Map<String, dynamic>>(
        ApiEndpoints.refresh,
        data: {'refresh_token': refreshToken},
      );
      final session = response.data?['data'];
      final access = session is Map ? session['access_token'] : null;
      final refresh = session is Map ? session['refresh_token'] : null;
      if (access is! String || access.isEmpty) return const RefreshRejected();

      await _tokens.saveTokens(
        accessToken: access,
        refreshToken: refresh is String ? refresh : null,
      );
      return Refreshed(access);
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      // 401: refresh token invalid/expired or account inactive.
      // 422: the stored token is malformed. Either way it will never work.
      if (status == 401 || status == 422) return const RefreshRejected();
      return RefreshFailed(e);
    }
  }
}
