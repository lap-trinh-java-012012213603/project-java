import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Cấu hình môi trường đọc từ `--dart-define` lúc biên dịch/chạy.
///
/// Ví dụ:
/// `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080`
class AppEnv {
  const AppEnv({
    required this.apiBaseUrl,
    required this.wsBaseUrl,
    required this.googleServerClientId,
    required this.deepLinkScheme,
  });

  static const Duration defaultHttpTimeout = Duration(seconds: 20);
  static const Duration aiHttpTimeout = Duration(seconds: 120);

  static const String _definedApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
  );
  static const String _definedWsBaseUrl = String.fromEnvironment('WS_BASE_URL');
  static const String _definedGoogleClientId = String.fromEnvironment(
    'GOOGLE_SERVER_CLIENT_ID',
  );
  static const String _definedDeepLinkScheme = String.fromEnvironment(
    'APP_DEEP_LINK_SCHEME',
    defaultValue: 'analoghub',
  );

  final String apiBaseUrl;
  final String wsBaseUrl;
  final String googleServerClientId;
  final String deepLinkScheme;

  factory AppEnv.fromDefines({TargetPlatform? platformOverride}) {
    final platform = platformOverride ?? defaultTargetPlatform;
    final defaultHost = platform == TargetPlatform.android
        ? 'http://10.0.2.2:8080'
        : 'http://localhost:8080';

    final normalizedApi = _stripTrailingSlash(
      _definedApiBaseUrl.isNotEmpty ? _definedApiBaseUrl : defaultHost,
    );
    final normalizedWs = _definedWsBaseUrl.isNotEmpty
        ? _stripTrailingSlash(_definedWsBaseUrl)
        : deriveWebSocketUrl(normalizedApi);

    return AppEnv(
      apiBaseUrl: normalizedApi,
      wsBaseUrl: normalizedWs,
      googleServerClientId: _definedGoogleClientId,
      deepLinkScheme: _definedDeepLinkScheme,
    );
  }

  /// Chuyển `http(s)://host[:port]` thành `ws(s)://host[:port]/ws` khớp WebSocketConfig backend.
  static String deriveWebSocketUrl(String httpBaseUrl) {
    final cleaned = _stripTrailingSlash(httpBaseUrl);
    final uri = Uri.tryParse(cleaned);
    if (uri == null || !uri.hasScheme) {
      return 'ws://localhost:8080/ws';
    }
    final wsScheme = uri.scheme == 'https' ? 'wss' : 'ws';
    final wsPath = uri.path.endsWith('/ws') ? uri.path : '${uri.path}/ws';
    return uri.replace(scheme: wsScheme, path: wsPath).toString();
  }

  static String _stripTrailingSlash(String raw) {
    var result = raw.trim();
    while (result.endsWith('/')) {
      result = result.substring(0, result.length - 1);
    }
    return result;
  }
}

final appEnvProvider = Provider<AppEnv>((ref) => AppEnv.fromDefines());
