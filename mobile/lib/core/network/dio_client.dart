import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../config/app_env.dart';
import '../storage/auth_session.dart';
import '../storage/token_storage.dart';
import 'api_envelope.dart';

const Set<String> _mutatingHttpMethods = {'POST', 'PUT', 'PATCH', 'DELETE'};

/// Các đường dẫn công khai không đính kèm Bearer token cũ khi gọi.
const List<String> _publicAuthPaths = [
  '/auth/login',
  '/auth/register',
  '/auth/oauth2/google',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
];

/// Các đường dẫn bỏ qua luồng tự động refresh khi nhận 401.
const List<String> _refreshBypassPaths = [..._publicAuthPaths, '/auth/logout'];

bool _matchesAnyPath(String path, List<String> patterns) {
  return patterns.any((pattern) => path.contains(pattern));
}

typedef OnTokensRefreshed =
    Future<void> Function(String accessToken, String? refreshToken);
typedef OnSessionExpired = Future<void> Function();

/// Interceptor gắn Bearer token, Idempotency-Key (UUIDv7) cho mutating requests
/// và nâng timeout lên 120s cho các endpoint `/api/v1/ai/`.
class AnalogRequestInterceptor extends Interceptor {
  AnalogRequestInterceptor({required this.tokenStorage, Uuid? uuid})
    : _uuid = uuid ?? const Uuid();

  final TokenStorage tokenStorage;
  final Uuid _uuid;

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    try {
      final path = options.path;
      if (!_matchesAnyPath(path, _publicAuthPaths) &&
          !_hasHeaderIgnoreCase(options.headers, 'Authorization')) {
        final token = await tokenStorage.readAccessToken();
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
      }

      if (options.data is FormData) {
        options.headers.remove('Content-Type');
        options.headers.remove('content-type');
      }

      final method = options.method.toUpperCase();
      if (_mutatingHttpMethods.contains(method) &&
          !_hasHeaderIgnoreCase(options.headers, 'Idempotency-Key') &&
          !_hasHeaderIgnoreCase(options.headers, 'X-Idempotency-Key')) {
        options.headers['Idempotency-Key'] = _uuid.v7();
      }

      if (path.contains('/api/v1/ai/')) {
        if (options.receiveTimeout == null ||
            options.receiveTimeout! < AppEnv.aiHttpTimeout) {
          options.receiveTimeout = AppEnv.aiHttpTimeout;
        }
        if (options.sendTimeout == null ||
            options.sendTimeout! < AppEnv.aiHttpTimeout) {
          options.sendTimeout = AppEnv.aiHttpTimeout;
        }
      }

      handler.next(options);
    } catch (error, stackTrace) {
      handler.reject(
        DioException(
          requestOptions: options,
          error: error,
          stackTrace: stackTrace,
        ),
      );
    }
  }

  bool _hasHeaderIgnoreCase(Map<String, dynamic> headers, String target) {
    final lower = target.toLowerCase();
    return headers.keys.any((key) => key.toLowerCase() == lower);
  }
}

/// Single-Flight Refresh Mutex Interceptor:
/// Khi nhiều request cùng gặp 401, chỉ gọi `/api/v1/auth/refresh` đúng 1 lần,
/// các request khác chờ hoàn tất rồi replay với accessToken mới. Nếu refresh thất bại,
/// xóa token và gọi [onSessionExpired] để điều hướng về `/login`.
class AuthRefreshInterceptor extends Interceptor {
  AuthRefreshInterceptor({
    required this.dio,
    required this.refreshDio,
    required this.tokenStorage,
    this.onTokensRefreshed,
    this.onSessionExpired,
    Uuid? uuid,
  }) : _uuid = uuid ?? const Uuid();

  static const String _retriedKey = '_analog_retried';

  final Dio dio;
  final Dio refreshDio;
  final TokenStorage tokenStorage;
  final OnTokensRefreshed? onTokensRefreshed;
  final OnSessionExpired? onSessionExpired;
  final Uuid _uuid;

  Future<String>? _refreshInFlight;

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final statusCode = err.response?.statusCode;
    final requestOptions = err.requestOptions;
    final alreadyRetried = requestOptions.extra[_retriedKey] == true;

    if (statusCode != 401 ||
        alreadyRetried ||
        _matchesAnyPath(requestOptions.path, _refreshBypassPaths)) {
      handler.next(err);
      return;
    }

    try {
      final failedToken = _extractBearer(requestOptions.headers);
      final newAccessToken = await _resolveFreshToken(failedToken);

      final retryHeaders = Map<String, dynamic>.from(requestOptions.headers)
        ..['Authorization'] = 'Bearer $newAccessToken';
      final retryExtra = Map<String, dynamic>.from(requestOptions.extra)
        ..[_retriedKey] = true;

      final retryOptions = requestOptions.copyWith(
        headers: retryHeaders,
        extra: retryExtra,
      );

      final replayResponse = await dio.fetch<dynamic>(retryOptions);
      handler.resolve(replayResponse);
    } catch (refreshError) {
      if (refreshError is DioException) {
        handler.next(refreshError);
      } else {
        handler.next(
          DioException(
            requestOptions: requestOptions,
            response: err.response,
            error: refreshError,
            type: DioExceptionType.badResponse,
          ),
        );
      }
    }
  }

  Future<String> _resolveFreshToken(String? failedToken) async {
    // Nếu 1 request khác vừa hoàn tất refresh trước đó vài ms, dùng ngay token mới.
    if (_refreshInFlight == null) {
      final latestStored = await tokenStorage.readAccessToken();
      if (latestStored != null &&
          latestStored.isNotEmpty &&
          failedToken != null &&
          latestStored != failedToken) {
        return latestStored;
      }
    }

    final existing = _refreshInFlight;
    if (existing != null) {
      return existing;
    }

    final completer = Completer<String>();
    _refreshInFlight = completer.future;

    try {
      final newToken = await _performTokenRefresh();
      completer.complete(newToken);
      return newToken;
    } catch (error, stackTrace) {
      completer.completeError(error, stackTrace);
      rethrow;
    } finally {
      _refreshInFlight = null;
    }
  }

  Future<String> _performTokenRefresh() async {
    final storedRefreshToken = await tokenStorage.readRefreshToken();
    if (storedRefreshToken == null || storedRefreshToken.isEmpty) {
      await _handleRefreshFailure();
      throw const ApiException(
        code: 'UNAUTHORIZED',
        statusCode: 401,
        message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      );
    }

    try {
      final response = await refreshDio.post<dynamic>(
        '/api/v1/auth/refresh',
        data: {'refreshToken': storedRefreshToken},
        options: Options(
          headers: {
            'Content-Type': Headers.jsonContentType,
            'Idempotency-Key': _uuid.v7(),
          },
        ),
      );

      final rawData = unwrapApiData<dynamic>(response.data);
      if (rawData is! Map) {
        throw const ApiException(
          code: 'UNAUTHORIZED',
          statusCode: 401,
          message: 'Phản hồi làm mới phiên không hợp lệ.',
        );
      }

      final newAccessToken = rawData['accessToken']?.toString();
      final rotatedRefreshToken = rawData['refreshToken']?.toString();

      if (newAccessToken == null || newAccessToken.isEmpty) {
        throw const ApiException(
          code: 'UNAUTHORIZED',
          statusCode: 401,
          message: 'Không nhận được mã phiên mới.',
        );
      }

      await tokenStorage.saveTokens(
        accessToken: newAccessToken,
        refreshToken: rotatedRefreshToken ?? storedRefreshToken,
      );
      if (onTokensRefreshed != null) {
        await onTokensRefreshed!(
          newAccessToken,
          rotatedRefreshToken ?? storedRefreshToken,
        );
      }
      return newAccessToken;
    } catch (_) {
      await _handleRefreshFailure();
      rethrow;
    }
  }

  Future<void> _handleRefreshFailure() async {
    await tokenStorage.clearAll();
    if (onSessionExpired != null) {
      await onSessionExpired!();
    }
  }

  String? _extractBearer(Map<String, dynamic> headers) {
    for (final entry in headers.entries) {
      if (entry.key.toLowerCase() == 'authorization') {
        final raw = entry.value?.toString() ?? '';
        if (raw.toLowerCase().startsWith('bearer ')) {
          return raw.substring(7).trim();
        }
      }
    }
    return null;
  }
}

/// Tạo cặp `Dio` chính và `refreshDio` (không gắn AuthRefreshInterceptor để tránh vòng lặp).
Dio createAnalogDio({
  required String baseUrl,
  required TokenStorage tokenStorage,
  OnTokensRefreshed? onTokensRefreshed,
  OnSessionExpired? onSessionExpired,
  HttpClientAdapter? httpClientAdapter,
  HttpClientAdapter? refreshHttpClientAdapter,
  Uuid? uuid,
}) {
  final baseOptions = BaseOptions(
    baseUrl: baseUrl,
    connectTimeout: AppEnv.defaultHttpTimeout,
    receiveTimeout: AppEnv.defaultHttpTimeout,
    sendTimeout: AppEnv.defaultHttpTimeout,
    headers: const {
      'Accept': Headers.jsonContentType,
      'Content-Type': Headers.jsonContentType,
    },
  );

  final dio = Dio(baseOptions);
  if (httpClientAdapter != null) {
    dio.httpClientAdapter = httpClientAdapter;
  }

  final refreshDio = Dio(baseOptions.copyWith());
  if (refreshHttpClientAdapter != null) {
    refreshDio.httpClientAdapter = refreshHttpClientAdapter;
  } else if (httpClientAdapter != null) {
    refreshDio.httpClientAdapter = httpClientAdapter;
  }

  dio.interceptors.addAll([
    AnalogRequestInterceptor(tokenStorage: tokenStorage, uuid: uuid),
    AuthRefreshInterceptor(
      dio: dio,
      refreshDio: refreshDio,
      tokenStorage: tokenStorage,
      onTokensRefreshed: onTokensRefreshed,
      onSessionExpired: onSessionExpired,
      uuid: uuid,
    ),
  ]);

  return dio;
}

final dioProvider = Provider<Dio>((ref) {
  final env = ref.watch(appEnvProvider);
  final tokenStorage = ref.watch(tokenStorageProvider);

  return createAnalogDio(
    baseUrl: env.apiBaseUrl,
    tokenStorage: tokenStorage,
    onTokensRefreshed: (accessToken, _) async {
      await ref
          .read(authSessionProvider.notifier)
          .updateAccessToken(accessToken);
    },
    onSessionExpired: () async {
      await ref.read(authSessionProvider.notifier).logout();
    },
  );
});
