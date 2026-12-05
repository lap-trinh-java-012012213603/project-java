import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'token_storage.dart';

/// Hai chế độ giao diện trong cùng một ứng dụng Mobile AnalogHub.
enum AppMode { photographer, shipper }

/// Các mã vai trò khớp với `RoleCode` ở Backend.
abstract final class UserRoles {
  static const String customer = 'CUSTOMER';
  static const String deliveryPartner = 'DELIVERY_PARTNER';
  static const String labOwner = 'LAB_OWNER';
  static const String expert = 'EXPERT';
  static const String admin = 'ADMIN';
}

class SessionUser {
  const SessionUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.roles,
    this.phoneNumber,
    this.avatarUrl,
  });

  final String id;
  final String email;
  final String fullName;
  final Set<String> roles;
  final String? phoneNumber;
  final String? avatarUrl;

  bool hasRole(String role) => roles.contains(role);

  bool get isDeliveryPartner => hasRole(UserRoles.deliveryPartner);

  Map<String, dynamic> toJson() => {
    'id': id,
    'email': email,
    'fullName': fullName,
    'roles': roles.toList(),
    'phoneNumber': phoneNumber,
    'avatarUrl': avatarUrl,
  };

  factory SessionUser.fromJson(Map<String, dynamic> json) {
    final rawRoles = json['roles'];
    final parsedRoles = <String>{};
    if (rawRoles is List) {
      for (final item in rawRoles) {
        if (item != null) parsedRoles.add(item.toString());
      }
    }
    return SessionUser(
      id: (json['id'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      fullName: (json['fullName'] ?? '').toString(),
      roles: parsedRoles,
      phoneNumber: json['phoneNumber']?.toString(),
      avatarUrl: json['avatarUrl']?.toString(),
    );
  }
}

class AuthSessionState {
  const AuthSessionState({
    this.isHydrated = false,
    this.isAuthenticated = false,
    this.accessToken,
    this.user,
    this.mode = AppMode.photographer,
  });

  final bool isHydrated;
  final bool isAuthenticated;
  final String? accessToken;
  final SessionUser? user;
  final AppMode mode;

  bool get canUseShipperMode => user?.isDeliveryPartner ?? false;

  AuthSessionState copyWith({
    bool? isHydrated,
    bool? isAuthenticated,
    String? accessToken,
    bool clearAccessToken = false,
    SessionUser? user,
    bool clearUser = false,
    AppMode? mode,
  }) {
    return AuthSessionState(
      isHydrated: isHydrated ?? this.isHydrated,
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      accessToken: clearAccessToken ? null : (accessToken ?? this.accessToken),
      user: clearUser ? null : (user ?? this.user),
      mode: mode ?? this.mode,
    );
  }
}

class AuthSessionNotifier extends Notifier<AuthSessionState> {
  @override
  AuthSessionState build() => const AuthSessionState();

  TokenStorage get _storage => ref.read(tokenStorageProvider);

  Future<void> hydrate() async {
    final token = await _storage.readAccessToken();
    final rawUser = await _storage.readUserJson();
    SessionUser? restoredUser;
    if (rawUser != null && rawUser.isNotEmpty) {
      try {
        final decoded = jsonDecode(rawUser);
        if (decoded is Map<String, dynamic>) {
          restoredUser = SessionUser.fromJson(decoded);
        }
      } catch (_) {
        // Bỏ qua cache lỗi cấu trúc, để lần gọi /users/me tiếp theo tự đồng bộ.
      }
    }

    state = state.copyWith(
      isHydrated: true,
      isAuthenticated: token != null && token.isNotEmpty,
      accessToken: token,
      user: restoredUser,
    );
  }

  Future<void> setAuthenticated({
    required String accessToken,
    String? refreshToken,
    SessionUser? user,
  }) async {
    await _storage.saveTokens(
      accessToken: accessToken,
      refreshToken: refreshToken,
    );
    if (user != null) {
      await _storage.saveUserJson(jsonEncode(user.toJson()));
    }
    state = state.copyWith(
      isHydrated: true,
      isAuthenticated: true,
      accessToken: accessToken,
      user: user ?? state.user,
    );
  }

  Future<void> updateAccessToken(String accessToken) async {
    await _storage.saveTokens(accessToken: accessToken);
    state = state.copyWith(isAuthenticated: true, accessToken: accessToken);
  }

  Future<void> updateUser(SessionUser user) async {
    await _storage.saveUserJson(jsonEncode(user.toJson()));
    final nextMode = !user.isDeliveryPartner && state.mode == AppMode.shipper
        ? AppMode.photographer
        : state.mode;
    state = state.copyWith(user: user, mode: nextMode);
  }

  /// Chuyển đổi chế độ Photographer ↔ Shipper.
  /// Trả về `false` nếu người dùng chưa có vai trò `DELIVERY_PARTNER`.
  bool switchMode(AppMode targetMode) {
    if (targetMode == AppMode.shipper && !state.canUseShipperMode) {
      return false;
    }
    state = state.copyWith(mode: targetMode);
    return true;
  }

  Future<void> logout() async {
    await _storage.clearAll();
    state = const AuthSessionState(
      isHydrated: true,
      isAuthenticated: false,
      mode: AppMode.photographer,
    );
  }
}

final authSessionProvider =
    NotifierProvider<AuthSessionNotifier, AuthSessionState>(
      AuthSessionNotifier.new,
    );
