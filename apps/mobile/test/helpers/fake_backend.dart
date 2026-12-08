import 'dart:convert';
import 'dart:typed_data';

import 'package:backofhouse/core/network/api_client.dart';
import 'package:backofhouse/core/storage/token_storage.dart';
import 'package:dio/dio.dart';

/// Shared doubles for testing remote data sources against the app API
/// contract without a network.

/// In-memory stand-in for the keychain.
class MemoryTokens implements TokenStorage {
  String? access;
  String? refresh;
  String? sessionUser;

  @override
  Future<String?> readSessionUser() async => sessionUser;

  @override
  Future<void> saveSessionUser(String json) async => sessionUser = json;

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
  Future<void> clear() async => access = refresh = sessionUser = null;
}

typedef FakeReply = ({int status, Object? body});

/// Answers requests from [handler] and records what was sent.
class FakeBackend implements HttpClientAdapter {
  FakeBackend(this.handler);

  /// Replies `{ "data": body }` with 200 to every request.
  factory FakeBackend.data(Object? body) =>
      FakeBackend((_) => (status: 200, body: {'data': body}));

  final FakeReply Function(RequestOptions options) handler;
  final requests = <RequestOptions>[];

  RequestOptions get last => requests.last;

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

/// Base options matching `dioProvider`.
BaseOptions fakeApiOptions() => BaseOptions(
  baseUrl: 'https://api.test/api/app/v1',
  validateStatus: (s) => s != null && s < 400,
);

/// A bare [Dio] on [backend], without the auth interceptor.
Dio fakeDio(FakeBackend backend) =>
    Dio(fakeApiOptions())..httpClientAdapter = backend;

/// An [ApiClient] on [backend], for remote data source tests.
ApiClient fakeApiClient(FakeBackend backend) => ApiClient(fakeDio(backend));
