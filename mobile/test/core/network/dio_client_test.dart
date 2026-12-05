import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/config/app_env.dart';
import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

class _InMemoryTokenStorage implements TokenStorage {
  String? accessToken;
  String? refreshToken;
  String? userJson;

  @override
  Future<String?> readAccessToken() async => accessToken;

  @override
  Future<String?> readRefreshToken() async => refreshToken;

  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {
    this.accessToken = accessToken;
    if (refreshToken != null) {
      this.refreshToken = refreshToken;
    }
  }

  @override
  Future<String?> readUserJson() async => userJson;

  @override
  Future<void> saveUserJson(String userJson) async {
    this.userJson = userJson;
  }

  @override
  Future<void> clearAll() async {
    accessToken = null;
    refreshToken = null;
    userJson = null;
  }
}

typedef _FetchHandler =
    Future<ResponseBody> Function(
      RequestOptions options,
      Stream<Uint8List>? requestStream,
    );

class _FakeHttpClientAdapter implements HttpClientAdapter {
  _FakeHttpClientAdapter(this.handler);

  final _FetchHandler handler;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) => handler(options, requestStream);

  @override
  void close({bool force = false}) {}
}

ResponseBody _jsonResponse(Object body, {int statusCode = 200}) {
  return ResponseBody.fromString(
    jsonEncode(body),
    statusCode,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  final uuidV7Regex = RegExp(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
    caseSensitive: false,
  );

  group('AnalogRequestInterceptor', () {
    test('attaches Bearer token, UUIDv7 Idempotency-Key on mutations, and 120s timeout on AI routes', () async {
      final storage = _InMemoryTokenStorage()..accessToken = 'valid-jwt';
      final captured = <RequestOptions>[];

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _FakeHttpClientAdapter((options, _) async {
          captured.add(options);
          return _jsonResponse({'success': true, 'data': 'ok'});
        }),
      );

      await dio.get<dynamic>('/api/v1/labs');
      await dio.post<dynamic>('/api/v1/orders', data: {'labId': '1'});
      await dio.post<dynamic>('/api/v1/ai/chat', data: {'q': 'C-41'});
      await dio.post<dynamic>('/api/v1/auth/login', data: {'email': 'a@b.c'});

      expect(captured[0].headers['Authorization'], 'Bearer valid-jwt');
      expect(captured[0].headers['Idempotency-Key'], isNull);
      expect(captured[0].receiveTimeout, AppEnv.defaultHttpTimeout);

      expect(captured[1].headers['Authorization'], 'Bearer valid-jwt');
      expect(
        uuidV7Regex.hasMatch(captured[1].headers['Idempotency-Key'] as String),
        isTrue,
      );

      expect(captured[2].receiveTimeout, AppEnv.aiHttpTimeout);
      expect(captured[2].sendTimeout, AppEnv.aiHttpTimeout);
      expect(
        uuidV7Regex.hasMatch(captured[2].headers['Idempotency-Key'] as String),
        isTrue,
      );

      // Không gắn Bearer token cũ cho endpoint login công khai
      expect(captured[3].headers['Authorization'], isNull);
    });
  });

  group('AuthRefreshInterceptor (Single-Flight Refresh Mutex)', () {
    test('coalesces concurrent 401 responses into a single /api/v1/auth/refresh call and replays all queued requests', () async {
      final storage = _InMemoryTokenStorage()
        ..accessToken = 'expired-token'
        ..refreshToken = 'refresh-token-v1';

      var refreshCallCount = 0;
      var refreshedCallbackCount = 0;
      String? refreshIdempotencyKey;

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        onTokensRefreshed: (access, refresh) async {
          refreshedCallbackCount++;
        },
        httpClientAdapter: _FakeHttpClientAdapter((options, _) async {
          if (options.path.contains('/api/v1/auth/refresh')) {
            refreshCallCount++;
            refreshIdempotencyKey =
                options.headers['Idempotency-Key']?.toString();
            await Future<void>.delayed(const Duration(milliseconds: 40));
            return _jsonResponse({
              'success': true,
              'code': 'SUCCESS',
              'data': {
                'accessToken': 'fresh-token-v2',
                'refreshToken': 'refresh-token-v2',
              },
            });
          }

          if (options.headers['Authorization'] != 'Bearer fresh-token-v2') {
            return _jsonResponse(
              {'success': false, 'code': 'SEC_TOKEN_EXPIRED'},
              statusCode: 401,
            );
          }

          return _jsonResponse({
            'success': true,
            'data': {'path': options.path},
          });
        }),
      );

      final responses = await Future.wait([
        dio.get<dynamic>('/api/v1/orders'),
        dio.get<dynamic>('/api/v1/wallet'),
        dio.get<dynamic>('/api/v1/archive/rolls'),
      ]);

      expect(refreshCallCount, 1);
      expect(refreshedCallbackCount, 1);
      expect(refreshIdempotencyKey, isNotNull);
      expect(uuidV7Regex.hasMatch(refreshIdempotencyKey!), isTrue);
      expect(storage.accessToken, 'fresh-token-v2');
      expect(storage.refreshToken, 'refresh-token-v2');
      expect(responses.map((r) => r.statusCode).toList(), [200, 200, 200]);
    });

    test('clears tokens and triggers onSessionExpired when refresh fails', () async {
      final storage = _InMemoryTokenStorage()
        ..accessToken = 'expired-token'
        ..refreshToken = 'revoked-refresh';

      var refreshCallCount = 0;
      var sessionExpiredCalls = 0;

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        onSessionExpired: () async {
          sessionExpiredCalls++;
        },
        httpClientAdapter: _FakeHttpClientAdapter((options, _) async {
          if (options.path.contains('/api/v1/auth/refresh')) {
            refreshCallCount++;
            await Future<void>.delayed(const Duration(milliseconds: 20));
            return _jsonResponse(
              {'success': false, 'code': 'IAM_REFRESH_TOKEN_REUSE_DETECTED'},
              statusCode: 401,
            );
          }
          return _jsonResponse(
            {'success': false, 'code': 'SEC_TOKEN_EXPIRED'},
            statusCode: 401,
          );
        }),
      );

      final results = await Future.wait([
        dio
            .get<dynamic>('/api/v1/orders')
            .then<Object>((r) => r)
            .catchError((Object e) => e),
        dio
            .get<dynamic>('/api/v1/wallet')
            .then<Object>((r) => r)
            .catchError((Object e) => e),
      ]);

      expect(refreshCallCount, 1);
      expect(sessionExpiredCalls, 1);
      expect(storage.accessToken, isNull);
      expect(storage.refreshToken, isNull);
      expect(results.every((item) => item is DioException), isTrue);
    });

    test('does not trigger refresh for 401 on /api/v1/auth/login', () async {
      final storage = _InMemoryTokenStorage()..refreshToken = 'some-refresh';
      var refreshCallCount = 0;

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _FakeHttpClientAdapter((options, _) async {
          if (options.path.contains('/api/v1/auth/refresh')) {
            refreshCallCount++;
          }
          return _jsonResponse(
            {'success': false, 'code': 'UNAUTHORIZED'},
            statusCode: 401,
          );
        }),
      );

      await expectLater(
        dio.post<dynamic>('/api/v1/auth/login', data: {'email': 'x@y.z'}),
        throwsA(isA<DioException>()),
      );
      expect(refreshCallCount, 0);
    });
  });

  group('S3UploadClient', () {
    test('uploads bytes to presigned URL without Authorization or Idempotency-Key headers', () async {
      RequestOptions? capturedOptions;
      final dio = Dio();
      dio.httpClientAdapter = _FakeHttpClientAdapter((options, stream) async {
        capturedOptions = options;
        return ResponseBody.fromString('', 200);
      });

      final client = S3UploadClient(dio: dio);
      await client.uploadBytesToPresignedUrl(
        uploadUrl: 'https://minio.local/analoghub/roll-1.jpg?X-Amz-Signature=abc',
        bytes: Uint8List.fromList([1, 2, 3, 4]),
        contentType: 'image/jpeg',
      );

      expect(capturedOptions, isNotNull);
      expect(capturedOptions!.method, 'PUT');
      expect(capturedOptions!.headers['Authorization'], isNull);
      expect(capturedOptions!.headers['Idempotency-Key'], isNull);
      expect(capturedOptions!.headers[Headers.contentTypeHeader], 'image/jpeg');
      expect(capturedOptions!.headers[Headers.contentLengthHeader], 4);
    });
  });
}
