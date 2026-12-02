import 'package:dio/dio.dart';

import '../storage/token_storage.dart';
import 'token_refresher.dart';

/// Attaches the bearer token to outgoing requests. When the backend rejects
/// it (401), refreshes the session once and retries the request; only when
/// the refresh token is refused too does it clear the session and signal
/// the app, so the router can bounce the user back to sign in.
class AuthInterceptor extends Interceptor {
  AuthInterceptor({
    required this.tokenStorage,
    required this.refresher,
    required this.retry,
    required this.onUnauthorized,
  });

  final TokenStorage tokenStorage;
  final TokenRefresher refresher;

  /// Re-sends a request (through the same client, so it is authorised again).
  final Future<Response<dynamic>> Function(RequestOptions options) retry;

  /// Invoked once the session is definitely over.
  final Future<void> Function() onUnauthorized;

  /// Set on requests that mint tokens (sign in, sign up, phone code). They
  /// must not carry a stale token, and their 401 means wrong credentials,
  /// not an expired session.
  static const skipAuthKey = 'skipAuth';
  static const _retriedKey = 'authRetried';
  static const _sentTokenKey = 'authSentToken';

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (options.extra[skipAuthKey] != true) {
      final token = await tokenStorage.readAccessToken();
      if (token != null && token.isNotEmpty) {
        options.headers['Authorization'] = 'Bearer $token';
        options.extra[_sentTokenKey] = token;
      }
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final options = err.requestOptions;
    if (err.response?.statusCode != 401 || options.extra[skipAuthKey] == true) {
      return handler.next(err);
    }

    final sentToken = options.extra[_sentTokenKey] as String?;
    // No token was sent, or the retry was refused as well: nothing to renew.
    if (sentToken == null || options.extra[_retriedKey] == true) {
      await _endSession();
      return handler.next(err);
    }

    switch (await refresher.refresh(failedAccessToken: sentToken)) {
      case Refreshed():
        options.extra[_retriedKey] = true;
        try {
          return handler.resolve(await retry(options));
        } on DioException catch (e) {
          return handler.next(e);
        }
      case RefreshRejected():
        await _endSession();
        return handler.next(err);
      case RefreshFailed():
        // Offline or the server hiccuped: keep the session, report the 401.
        return handler.next(err);
    }
  }

  Future<void> _endSession() async {
    await tokenStorage.clear();
    await onUnauthorized();
  }
}
