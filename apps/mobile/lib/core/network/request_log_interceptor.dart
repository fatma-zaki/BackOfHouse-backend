import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

/// Logs one line per request outcome: method, path, status, duration, and for
/// failures the error `code` and `trace_id` from the error envelope.
///
/// Bodies, headers and query strings are never written: they carry passwords,
/// tokens, verification codes and personal data.
class RequestLogInterceptor extends Interceptor {
  RequestLogInterceptor({void Function(String line)? log})
    : _log = log ?? debugPrint;

  final void Function(String line) _log;

  static const _startedKey = 'boh.log.startedAt';

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    options.extra[_startedKey] = DateTime.now().microsecondsSinceEpoch;
    handler.next(options);
  }

  @override
  void onResponse(
    Response<dynamic> response,
    ResponseInterceptorHandler handler,
  ) {
    _log(
      '[api] ${response.statusCode} ${_describe(response.requestOptions)}'
      '${_elapsed(response.requestOptions)}',
    );
    handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final response = err.response;
    final status = response?.statusCode?.toString() ?? err.type.name;
    final buffer = StringBuffer('[api] $status ')
      ..write(_describe(err.requestOptions))
      ..write(_elapsed(err.requestOptions));
    final data = response?.data;
    if (data is Map) {
      final code = data['code'];
      final traceId = data['trace_id'];
      if (code is String) buffer.write(' code=$code');
      if (traceId is String) buffer.write(' trace=$traceId');
    }
    _log(buffer.toString());
    handler.next(err);
  }

  static String _describe(RequestOptions options) =>
      '${options.method} ${options.uri.path}';

  static String _elapsed(RequestOptions options) {
    final started = options.extra[_startedKey];
    if (started is! int) return '';
    final ms = (DateTime.now().microsecondsSinceEpoch - started) ~/ 1000;
    return ' ${ms}ms';
  }
}
