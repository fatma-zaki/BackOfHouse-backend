import 'dart:convert';
import 'dart:typed_data';

import 'package:backofhouse/core/network/api_client.dart';
import 'package:backofhouse/core/network/api_endpoints.dart';
import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/network/auth_interceptor.dart';
import 'package:backofhouse/core/network/token_refresher.dart';
import 'package:backofhouse/core/storage/token_storage.dart';
import 'package:backofhouse/features/auth/data/auth_remote_data_source.dart';
import 'package:backofhouse/features/auth/domain/account_type.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

/// In-memory stand-in for the keychain.
class _MemoryTokens implements TokenStorage {
  String? access;
  String? refresh;

  @override
  Future<String?> readAccessToken() async => access;

  @override
  Future<String?> readRefreshToken() async => refresh;

  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {
    access = accessToken;
    if (refreshToken != null) refresh = refreshToken;
  }

  @override
  Future<void> clear() async => access = refresh = null;
}

typedef _Reply = ({int status, Object? body});

/// Answers requests from a handler, and records what was sent.
class _FakeBackend implements HttpClientAdapter {
  _FakeBackend(this.handler);

  final _Reply Function(RequestOptions options) handler;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    final reply = handler(options);
    return ResponseBody.fromString(
      reply.body == null ? '' : jsonEncode(reply.body),
      reply.status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

const _user = {
  'id': 'u1',
  'full_name': 'Sara Ahmed',
  'email': 'sara@example.com',
  'phone': '+966501234567',
  'account_type': 'INDIVIDUAL',
  'profile_status': 'PROFESSIONAL',
  'headline': null,
  'avatar_url': null,
  'is_verified': false,
  'membership': null,
};

Map<String, Object?> _session(String access, String refresh) => {
  'data': {
    'access_token': access,
    'refresh_token': refresh,
    'expires_in': 900,
    'user': _user,
  },
};

const _unauthenticated = {
  'code': 'UNAUTHENTICATED',
  'message': 'Unauthenticated',
};

BaseOptions _options() => BaseOptions(
  baseUrl: 'https://api.test/api/app/v1',
  validateStatus: (s) => s != null && s < 400,
);

/// A client wired like `dioProvider`, against [backend].
({Dio dio, _MemoryTokens tokens, List<int> expiries}) _client(
  _FakeBackend backend,
) {
  final tokens = _MemoryTokens();
  final expiries = <int>[];
  final bare = Dio(_options())..httpClientAdapter = backend;
  final dio = Dio(_options())..httpClientAdapter = backend;
  dio.interceptors.add(
    AuthInterceptor(
      tokenStorage: tokens,
      refresher: TokenRefresher(bare, tokens),
      retry: dio.fetch,
      onUnauthorized: () async => expiries.add(1),
    ),
  );
  return (dio: dio, tokens: tokens, expiries: expiries);
}

String? _bearer(RequestOptions o) => o.headers['Authorization'] as String?;

void main() {
  group('AuthInterceptor', () {
    test('refreshes an expired access token once and retries', () async {
      final backend = _FakeBackend((o) {
        if (o.path == ApiEndpoints.refresh) {
          expect(o.data, {'refresh_token': 'r1'});
          return (status: 200, body: _session('a2', 'r2'));
        }
        return _bearer(o) == 'Bearer a2'
            ? (status: 200, body: {'data': _user})
            : (status: 401, body: _unauthenticated);
      });
      final c = _client(backend)
        ..tokens.access = 'a1'
        ..tokens.refresh = 'r1';

      final res = await c.dio.get<Map<String, dynamic>>(ApiEndpoints.me);

      expect(res.data!['data']['id'], 'u1');
      expect(c.tokens.access, 'a2');
      expect(c.tokens.refresh, 'r2', reason: 'refresh tokens rotate');
      expect(c.expiries, isEmpty);
      expect(backend.requests.map((r) => r.path), [
        ApiEndpoints.me,
        ApiEndpoints.refresh,
        ApiEndpoints.me,
      ]);
      expect(
        _bearer(backend.requests[1]),
        isNull,
        reason: 'refresh is unauthenticated',
      );
    });

    test('concurrent 401s share a single refresh', () async {
      final backend = _FakeBackend((o) {
        if (o.path == ApiEndpoints.refresh) {
          return (status: 200, body: _session('a2', 'r2'));
        }
        return _bearer(o) == 'Bearer a2'
            ? (status: 200, body: {'data': _user})
            : (status: 401, body: _unauthenticated);
      });
      final c = _client(backend)
        ..tokens.access = 'a1'
        ..tokens.refresh = 'r1';

      await Future.wait([
        c.dio.get<dynamic>(ApiEndpoints.me),
        c.dio.get<dynamic>(ApiEndpoints.me),
        c.dio.get<dynamic>(ApiEndpoints.me),
      ]);

      expect(
        backend.requests.where((r) => r.path == ApiEndpoints.refresh),
        hasLength(1),
      );
    });

    test('a refused refresh token ends the session', () async {
      final backend = _FakeBackend(
        (o) => (status: 401, body: _unauthenticated),
      );
      final c = _client(backend)
        ..tokens.access = 'a1'
        ..tokens.refresh = 'r1';

      await expectLater(
        c.dio.get<dynamic>(ApiEndpoints.me),
        throwsA(isA<DioException>()),
      );
      expect(c.tokens.access, isNull);
      expect(c.tokens.refresh, isNull);
      expect(c.expiries, [1]);
    });

    test('an unreachable refresh keeps the session', () async {
      final backend = _FakeBackend(
        (o) => o.path == ApiEndpoints.refresh
            ? (status: 503, body: {'code': 'SERVICE_UNAVAILABLE'})
            : (status: 401, body: _unauthenticated),
      );
      final c = _client(backend)
        ..tokens.access = 'a1'
        ..tokens.refresh = 'r1';

      await expectLater(
        c.dio.get<dynamic>(ApiEndpoints.me),
        throwsA(isA<DioException>()),
      );
      expect(c.tokens.access, 'a1');
      expect(c.expiries, isEmpty);
    });

    test('wrong credentials on sign in are not an expired session', () async {
      final backend = _FakeBackend(
        (o) => (
          status: 401,
          body: {'code': 'INVALID_CREDENTIALS', 'message': 'Wrong'},
        ),
      );
      final c = _client(backend)
        ..tokens.access = 'stale'
        ..tokens.refresh = 'r1';

      await expectLater(
        c.dio.post<dynamic>(
          ApiEndpoints.login,
          options: Options(extra: {AuthInterceptor.skipAuthKey: true}),
        ),
        throwsA(isA<DioException>()),
      );
      expect(_bearer(backend.requests.single), isNull);
      expect(backend.requests, hasLength(1), reason: 'no refresh attempted');
      expect(c.tokens.access, 'stale');
      expect(c.expiries, isEmpty);
    });
  });

  group('ApiException', () {
    ApiException fromReply(int status, Object? body) => ApiException.fromDio(
      DioException(
        type: DioExceptionType.badResponse,
        requestOptions: RequestOptions(),
        response: Response(
          requestOptions: RequestOptions(),
          statusCode: status,
          data: body,
        ),
      ),
    );

    test('maps the contract error code before the status', () {
      expect(
        fromReply(401, {'code': 'INVALID_CREDENTIALS'}).type,
        ApiErrorType.invalidCredentials,
      );
      expect(
        fromReply(422, {'code': 'INVALID_CODE'}).type,
        ApiErrorType.invalidCode,
      );
      expect(
        fromReply(409, {'code': 'EMAIL_TAKEN'}).type,
        ApiErrorType.emailTaken,
      );
      expect(
        fromReply(409, {'code': 'PHONE_TAKEN'}).type,
        ApiErrorType.phoneTaken,
      );
      expect(
        fromReply(429, {'code': 'RATE_LIMITED'}).type,
        ApiErrorType.tooManyRequests,
      );
    });

    test('keeps field errors and falls back to the status', () {
      final e = fromReply(422, {
        'code': 'VALIDATION_FAILED',
        'message': 'The given data was invalid.',
        'errors': {
          'phone': ['must be E.164'],
        },
      });
      expect(e.type, ApiErrorType.validation);
      expect(e.code, 'VALIDATION_FAILED');
      expect(e.errors, {
        'phone': ['must be E.164'],
      });
      expect(
        fromReply(409, {'code': 'NOT_EDITABLE'}).type,
        ApiErrorType.conflict,
      );
      expect(fromReply(500, null).type, ApiErrorType.server);
    });
  });

  group('AuthRemoteDataSource', () {
    test('reads the contract session and user envelopes', () async {
      final backend = _FakeBackend((o) {
        if (o.path == ApiEndpoints.login) {
          return (status: 200, body: _session('a1', 'r1'));
        }
        return (
          status: 200,
          body: {
            'data': {
              'id': 'c1',
              'full_name': 'Omar Khalid',
              'email': 'omar@stagepro.example',
              'account_type': 'COMPANY',
              'profile_status': null,
              'is_verified': false,
              'membership': {
                'company': {
                  'id': 'co1',
                  'name': 'StagePro',
                  'company_type': 'PRODUCTION',
                  'is_verified': false,
                  'capabilities': <String>[],
                },
                'role': 'OWNER',
                'permissions': ['EDIT_PROFILE'],
              },
            },
          },
        );
      });
      final dio = Dio(_options())..httpClientAdapter = backend;
      final source = AuthRemoteDataSource(ApiClient(dio));

      final session = await source.login(
        email: ' Sara@Example.com ',
        password: 'Password123',
        rememberMe: true,
      );
      expect(session.accessToken, 'a1');
      expect(session.refreshToken, 'r1');
      expect(session.user.fullName, 'Sara Ahmed');
      expect(backend.requests.single.data, {
        'email': 'Sara@Example.com',
        'password': 'Password123',
        'remember_me': true,
      });

      final me = await source.currentUser();
      expect(me.accountType, AccountType.company);
      expect(me.company!.name, 'StagePro');
    });
  });
}
