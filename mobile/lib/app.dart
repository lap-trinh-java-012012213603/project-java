import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'core/notifications/fcm_service.dart';
import 'core/realtime/stomp_client_manager.dart';
import 'core/router/app_router.dart';
import 'core/storage/auth_session.dart';
import 'core/theme/analog_theme.dart';

class AnalogHubApp extends ConsumerStatefulWidget {
  const AnalogHubApp({super.key, this.autoHydrate = true});

  /// Cho phép tắt tự đọc `FlutterSecureStorage` trong widget test thuần UI.
  final bool autoHydrate;

  @override
  ConsumerState<AnalogHubApp> createState() => _AnalogHubAppState();
}

class _AnalogHubAppState extends ConsumerState<AnalogHubApp> {
  @override
  void initState() {
    super.initState();
    if (widget.autoHydrate) {
      Future.microtask(() async {
        await ref.read(authSessionProvider.notifier).hydrate();
        if (!mounted) return;
        await ref.read(fcmServiceProvider).initialize();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    // Đồng bộ vòng đời STOMP và FCM theo phiên đăng nhập.
    ref.listen<AuthSessionState>(authSessionProvider, (previous, next) {
      unawaited(
        ref
            .read(fcmServiceProvider)
            .syncWithAuthSession(previous: previous, next: next),
      );
      final stomp = ref.read(stompClientManagerProvider);
      if (!next.isAuthenticated) {
        if (previous?.isAuthenticated == true) {
          stomp.disconnect();
        }
        return;
      }

      final tokenChanged =
          previous?.accessToken != next.accessToken &&
          next.accessToken != null &&
          next.accessToken!.isNotEmpty;
      if (tokenChanged) {
        if (previous?.isAuthenticated == true) {
          stomp.reconnectWithFreshToken();
        } else {
          stomp.connect();
        }
      }
    });

    final router = ref.watch(appRouterProvider);

    return MaterialApp.router(
      title: 'AnalogHub',
      debugShowCheckedModeBanner: false,
      theme: AnalogTheme.light(),
      routerConfig: router,
    );
  }
}
