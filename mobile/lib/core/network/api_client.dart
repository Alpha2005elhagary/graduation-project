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
///
/// [baseUrl] is the primary host. [backupBaseUrl] is optional and is tried
/// only when the primary cannot be reached or returns a server error.
class ApiClient {
  ApiClient({required this.baseUrl, this.backupBaseUrl = '', http.Client? client})
      : _client = client ?? http.Client();

  final String baseUrl;
  final String backupBaseUrl;
  final http.Client _client;

  /// Hosts to try, in order. The backup is used only for connection and
  /// server-side failures, never for 4xx client errors.
  List<String> get _bases => <String>[
        baseUrl,
        if (backupBaseUrl.trim().isNotEmpty) backupBaseUrl.trim(),
      ];

  Uri _uri(String base, String path) => Uri.parse('$base$path');

  /// Returns the bearer token of the signed-in user, if any.
  Future<String?> Function()? tokenProvider;

  /// Called when the API answers 401, so the session can be refreshed.
  Future<String?> Function()? onUnauthorized;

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

  Future<dynamic> get(String path, {bool auth = true}) => _send(
        (String base) async =>
            _client.get(_uri(base, path), headers: await _headers(auth: auth)),
        auth: auth,
      );

  Future<dynamic> post(String path,
          {Object? body, bool auth = true, Duration? timeout}) =>
      _send(
        (String base) async => _client.post(
          _uri(base, path),
          headers: await _headers(auth: auth),
          body: body == null ? null : jsonEncode(body),
        ),
        auth: auth,
        timeout: timeout,
      );

  Future<dynamic> put(String path, {Object? body, bool auth = true}) => _send(
        (String base) async => _client.put(
          _uri(base, path),
          headers: await _headers(auth: auth),
          body: body == null ? null : jsonEncode(body),
        ),
        auth: auth,
      );

  /// POSTs [body] and reads a newline-delimited JSON stream, one map per line.
  Stream<Map<String, dynamic>> postNdjson(
    String path, {
    Object? body,
    bool auth = true,
    Duration timeout = const Duration(seconds: 45),
  }) async* {
    final http.StreamedResponse response;
    try {
      response = await _openStream(path,
          body: body, auth: auth, timeout: timeout);
    } on ApiException {
      rethrow;
    } catch (e) {
      throw ApiException('Could not reach the server: $e');
    }
    String buffer = '';
    await for (final String chunk
        in response.stream.transform(utf8.decoder)) {
      buffer += chunk;
      int index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        final String line = buffer.substring(0, index).trim();
        buffer = buffer.substring(index + 1);
        if (line.isEmpty) continue;
        final Map<String, dynamic>? parsed = _decodeLine(line);
        if (parsed != null) yield parsed;
      }
    }
    final String rest = buffer.trim();
    if (rest.isNotEmpty) {
      final Map<String, dynamic>? parsed = _decodeLine(rest);
      if (parsed != null) yield parsed;
    }
  }

  static Map<String, dynamic>? _decodeLine(String line) {
    try {
      final dynamic decoded = jsonDecode(line);
      if (decoded is Map<String, dynamic>) return decoded;
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {
      // Ignore a malformed line.
    }
    return null;
  }

  /// POSTs [body] and reads a Server-Sent Events stream (`data: {...}`). Falls
  /// back to a single JSON object when the server answers with JSON instead.
  Stream<Map<String, dynamic>> postSse(
    String path, {
    Object? body,
    bool auth = true,
    Duration timeout = const Duration(seconds: 45),
  }) async* {
    final http.StreamedResponse response;
    try {
      response = await _openStream(path,
          body: body, auth: auth, timeout: timeout, acceptEventStream: true);
    } on ApiException {
      rethrow;
    } catch (e) {
      throw ApiException('Could not reach the server: $e');
    }
    final String contentType = response.headers['content-type'] ?? '';
    if (!contentType.contains('text/event-stream')) {
      final List<int> bytes = await response.stream.toBytes();
      final String text = utf8.decode(bytes);
      if (text.trim().isNotEmpty) {
        try {
          final dynamic decoded = jsonDecode(text);
          if (decoded is Map<String, dynamic>) {
            yield decoded;
          } else if (decoded is Map) {
            yield Map<String, dynamic>.from(decoded);
          }
        } catch (_) {
          // Ignore a body that is not JSON.
        }
      }
      return;
    }
    String buffer = '';
    await for (final String chunk
        in response.stream.transform(utf8.decoder)) {
      buffer += chunk;
      int index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        final String line = buffer.substring(0, index).trim();
        buffer = buffer.substring(index + 1);
        if (line.isEmpty || !line.startsWith('data:')) continue;
        final String payload = line.substring(5).trim();
        if (payload.isEmpty || payload == '[DONE]') continue;
        final Map<String, dynamic>? parsed = _decodeLine(payload);
        if (parsed != null) yield parsed;
      }
    }
    final String rest = buffer.trim();
    if (rest.isNotEmpty) {
      String candidate = rest;
      if (candidate.startsWith('data:')) candidate = candidate.substring(5).trim();
      if (candidate.isNotEmpty && candidate != '[DONE]') {
        final Map<String, dynamic>? parsed = _decodeLine(candidate);
        if (parsed != null) yield parsed;
      }
    }
  }

  Future<dynamic> _send(
    Future<http.Response> Function(String base) build, {
    required bool auth,
    Duration? timeout,
  }) async {
    final Duration limit = timeout ?? const Duration(seconds: 30);
    ApiException? lastError;

    for (final String base in _bases) {
      http.Response response;
      try {
        response = await build(base).timeout(limit);
      } on TimeoutException {
        lastError = const ApiException('Request timed out.');
        continue;
      } catch (e) {
        lastError = ApiException('Could not reach the server: $e');
        continue;
      }

      // One token refresh on 401, then retry the same host once.
      if (response.statusCode == 401 && auth && onUnauthorized != null) {
        final String? fresh = await onUnauthorized!.call();
        if (fresh != null && fresh.isNotEmpty) {
          try {
            response = await build(base).timeout(limit);
          } on TimeoutException {
            lastError = const ApiException('Request timed out.');
            continue;
          } catch (e) {
            lastError = ApiException('Could not reach the server: $e');
            continue;
          }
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

      // Client errors are not fixed by trying another host.
      if (response.statusCode >= 400 && response.statusCode < 500) {
        String message = 'Request failed (${response.statusCode}).';
        if (decoded is Map<String, dynamic>) {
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

      // Server error: try the backup host if there is one.
      lastError = ApiException('Request failed (${response.statusCode}).',
          statusCode: response.statusCode);
    }

    throw lastError ?? const ApiException('Request failed.');
  }

  Future<http.StreamedResponse> _openStream(
    String path, {
    Object? body,
    bool auth = true,
    Duration timeout = const Duration(seconds: 45),
    bool acceptEventStream = false,
  }) async {
    ApiException? lastError;

    for (final String base in _bases) {
      final http.Request request = http.Request('POST', _uri(base, path));
      final Map<String, String> headers = await _headers(auth: auth);
      if (acceptEventStream) headers['Accept'] = 'text/event-stream';
      request.headers.addAll(headers);
      if (body != null) request.body = jsonEncode(body);

      try {
        final http.StreamedResponse response =
            await _client.send(request).timeout(timeout);
        if (response.statusCode >= 200 && response.statusCode < 300) {
          return response;
        }
        await response.stream.drain<void>().catchError((_) {});
        final ApiException error = ApiException(
            'Request failed (${response.statusCode}).',
            statusCode: response.statusCode);
        if (response.statusCode >= 400 && response.statusCode < 500) {
          throw error;
        }
        lastError = error;
      } on TimeoutException {
        lastError = const ApiException('Request timed out.');
      } catch (e) {
        if (e is ApiException) rethrow;
        lastError = ApiException('Could not reach the server: $e');
      }
    }

    throw lastError ?? const ApiException('Request failed.');
  }

  void close() => _client.close();
}