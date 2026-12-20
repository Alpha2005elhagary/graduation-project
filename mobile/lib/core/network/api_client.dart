import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// A network error with a message that can be shown to the user.
class ApiException implements Exception {
  const ApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  bool get isUnauthorized => statusCode == 401 || statusCode == 403;

  @override
  String toString() => 'ApiException($statusCode): $message';
}

/// Thin JSON client over the MA3AK REST API.
class ApiClient {
  ApiClient({required this.baseUrl, http.Client? client})
      : _client = client ?? http.Client();

  final String baseUrl;
  final http.Client _client;

  /// Returns the bearer token of the signed-in user, if any.
  Future<String?> Function()? tokenProvider;

  /// Called when the API answers 401, so the session can be refreshed.
  Future<String?> Function()? onUnauthorized;

  Uri _uri(String path) => Uri.parse('$baseUrl$path');

  Future<Map<String, String>> _headers({bool auth = true}) async {
    final Map<String, String> headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (auth) {
      final String? token = await tokenProvider?.call();
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }
    return headers;
  }

  Future<dynamic> get(String path, {bool auth = true}) =>
      _send(() async => _client.get(_uri(path), headers: await _headers(auth: auth)), auth: auth, allowRetry: true);

  Future<dynamic> post(String path, {Object? body, bool auth = true, Duration? timeout}) => _send(
        () async => _client.post(
          _uri(path),
          headers: await _headers(auth: auth),
          body: body == null ? null : jsonEncode(body),
        ),
        auth: auth,
        allowRetry: true,
        timeout: timeout,
      );

  Future<dynamic> put(String path, {Object? body, bool auth = true}) => _send(
        () async => _client.put(
          _uri(path),
          headers: await _headers(auth: auth),
          body: body == null ? null : jsonEncode(body),
        ),
        auth: auth,
        allowRetry: true,
      );

  Future<dynamic> _send(
    Future<http.Response> Function() request, {
    required bool auth,
    required bool allowRetry,
    Duration? timeout,
  }) async {
    final Duration limit = timeout ?? const Duration(seconds: 30);
    http.Response response;
    try {
      response = await request().timeout(limit);
    } on TimeoutException {
      throw const ApiException('Request timed out.');
    } catch (e) {
      throw ApiException('Could not reach the server: $e');
    }

    if (response.statusCode == 401 && auth && allowRetry && onUnauthorized != null) {
      final String? fresh = await onUnauthorized!.call();
      if (fresh != null && fresh.isNotEmpty) {
        response = await request().timeout(limit);
      }
    }

    dynamic decoded;
    if (response.body.isNotEmpty) {
      try {
        decoded = jsonDecode(response.body);
      } catch (_) {
        decoded = null;
      }
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      return decoded;
    }

    String message = 'Request failed (${response.statusCode}).';
    if (decoded is Map<String, dynamic>) {
      // `message` holds the readable text; `error` is only a code such as
      // `auth.weak_password`. Use it only when there is no `message`.
      for (final String key in <String>['message', 'error', 'title']) {
        final dynamic value = decoded[key];
        if (value is String && value.trim().isNotEmpty) {
          message = value;
          break;
        }
      }
    }
    throw ApiException(message, statusCode: response.statusCode);
  }

  void close() => _client.close();
}