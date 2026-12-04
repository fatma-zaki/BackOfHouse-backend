import '../utils/paginated.dart';
import 'api_exception.dart';

/// Reading the app API's response envelopes (`contracts/app/openapi.yaml`):
/// single resources come as `{ "data": {...} }`, lists as
/// `{ "data": [...], "meta": { "page", "page_size", "has_more" } }`.
abstract final class ApiEnvelope {
  /// The object inside `{ "data": {...} }`.
  static Map<String, dynamic> data(Object? body) {
    final data = body is Map ? body['data'] : null;
    if (data is Map<String, dynamic>) return data;
    throw const ApiException(
      type: ApiErrorType.unknown,
      serverMessage: 'Response is missing its data object',
    );
  }

  /// An unpaged list: `{ "data": [...] }`.
  static List<T> list<T>(
    Object? body,
    T Function(Map<String, dynamic> json) item,
  ) => [for (final json in _items(body)) item(json)];

  /// One page of a paged list.
  static Paginated<T> page<T>(
    Object? body,
    T Function(Map<String, dynamic> json) item,
  ) {
    final meta = body is Map ? body['meta'] : null;
    if (meta is! Map) {
      throw const ApiException(
        type: ApiErrorType.unknown,
        serverMessage: 'Paged response is missing meta',
      );
    }
    return Paginated(
      items: list(body, item),
      page: (meta['page'] as num?)?.toInt() ?? 1,
      hasMore: meta['has_more'] == true,
    );
  }

  /// Query parameters for [request]: `?page=1&page_size=20`.
  static Map<String, dynamic> pageQuery(
    PageRequest request, [
    Map<String, dynamic> extra = const {},
  ]) => {
    'page': request.page,
    'page_size': request.pageSize,
    // Absent filters are left out rather than sent empty.
    for (final MapEntry(:key, :value) in extra.entries)
      if (value != null && value != '') key: value,
  };

  static Iterable<Map<String, dynamic>> _items(Object? body) {
    final data = body is Map ? body['data'] : null;
    if (data is! List) {
      throw const ApiException(
        type: ApiErrorType.unknown,
        serverMessage: 'Response is missing its data list',
      );
    }
    return data.whereType<Map<String, dynamic>>();
  }
}
