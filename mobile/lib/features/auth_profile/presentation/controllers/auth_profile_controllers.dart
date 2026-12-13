import 'dart:typed_data';

import 'package:analoghub_mobile/core/notifications/fcm_service.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class ProfileViewState {
  const ProfileViewState({
    required this.profile,
    this.stats = const ProfileQuickStats(),
    this.isUploadingAvatar = false,
  });

  final UserProfile profile;
  final ProfileQuickStats stats;
  final bool isUploadingAvatar;

  ProfileViewState copyWith({
    UserProfile? profile,
    ProfileQuickStats? stats,
    bool? isUploadingAvatar,
  }) {
    return ProfileViewState(
      profile: profile ?? this.profile,
      stats: stats ?? this.stats,
      isUploadingAvatar: isUploadingAvatar ?? this.isUploadingAvatar,
    );
  }
}

class ProfileController extends AsyncNotifier<ProfileViewState?> {
  @override
  Future<ProfileViewState?> build() async {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return null;
    }

    final repo = ref.read(authProfileRepositoryProvider);
    final results = await Future.wait<dynamic>([
      repo.getMyProfile(),
      repo.getProfileQuickStats(),
    ]);

    final profile = results[0] as UserProfile;
    final stats = results[1] as ProfileQuickStats;

    // Đồng bộ hồ sơ mới nhất (bao gồm vai trò mới duyệt như DELIVERY_PARTNER) vào phiên.
    await ref
        .read(authSessionProvider.notifier)
        .updateUser(profile.toSessionUser());

    return ProfileViewState(profile: profile, stats: stats);
  }

  Future<void> refreshProfile() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(build);
  }

  Future<void> updateProfile({
    required String fullName,
    required String phoneNumber,
    StylePreferences? stylePreferences,
  }) async {
    final current = state.value;
    final repo = ref.read(authProfileRepositoryProvider);
    final updated = await repo.updateMyProfile(
      fullName: fullName,
      phoneNumber: phoneNumber,
      avatarKey: current?.profile.avatarKey,
      stylePreferences: stylePreferences,
    );
    await ref
        .read(authSessionProvider.notifier)
        .updateUser(updated.toSessionUser());
    state = AsyncData(
      ProfileViewState(
        profile: updated,
        stats: current?.stats ?? const ProfileQuickStats(),
      ),
    );
  }

  Future<void> uploadAvatar({
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    final current = state.value;
    if (current != null) {
      state = AsyncData(current.copyWith(isUploadingAvatar: true));
    }
    try {
      final repo = ref.read(authProfileRepositoryProvider);
      final updated = await repo.uploadAvatarWithPresign(
        fileName: fileName,
        contentType: contentType,
        bytes: bytes,
      );
      await ref
          .read(authSessionProvider.notifier)
          .updateUser(updated.toSessionUser());
      state = AsyncData(
        ProfileViewState(
          profile: updated,
          stats: current?.stats ?? const ProfileQuickStats(),
          isUploadingAvatar: false,
        ),
      );
    } catch (error) {
      if (current != null) {
        state = AsyncData(current.copyWith(isUploadingAvatar: false));
      }
      rethrow;
    }
  }

  Future<void> logout() async {
    try {
      await ref.read(fcmServiceProvider).unregisterCurrentToken();
    } catch (_) {
      // Không chặn đăng xuất khi hủy FCM token thất bại.
    }
    final repo = ref.read(authProfileRepositoryProvider);
    final refreshToken = await ref
        .read(tokenStorageProvider)
        .readRefreshToken();
    try {
      await repo.logout(refreshToken: refreshToken);
    } catch (_) {
      // Vẫn xóa phiên cục bộ ngay cả khi mạng mất lúc đăng xuất.
    } finally {
      await ref.read(authSessionProvider.notifier).logout();
    }
  }
}

final profileControllerProvider =
    AsyncNotifierProvider<ProfileController, ProfileViewState?>(
      ProfileController.new,
    );

class AddressBookController extends AsyncNotifier<List<UserAddress>> {
  @override
  Future<List<UserAddress>> build() async {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return const [];
    }
    final addresses = await ref
        .read(authProfileRepositoryProvider)
        .getMyAddresses();
    return _sortDefaultFirst(addresses);
  }

  Future<void> reload() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(build);
  }

  Future<UserAddress> createAddress(UpsertAddressPayload payload) async {
    final created = await ref
        .read(authProfileRepositoryProvider)
        .createAddress(payload);
    final refreshed = await ref
        .read(authProfileRepositoryProvider)
        .getMyAddresses();
    state = AsyncData(_sortDefaultFirst(refreshed));
    return created;
  }

  Future<UserAddress> updateAddress(
    String id,
    UpsertAddressPayload payload,
  ) async {
    final updated = await ref
        .read(authProfileRepositoryProvider)
        .updateAddress(id, payload);
    final refreshed = await ref
        .read(authProfileRepositoryProvider)
        .getMyAddresses();
    state = AsyncData(_sortDefaultFirst(refreshed));
    return updated;
  }

  Future<void> setDefaultAddress(UserAddress address) async {
    if (address.isDefault) return;
    await updateAddress(
      address.id,
      address.toUpsertPayload(isDefaultOverride: true),
    );
  }

  Future<void> deleteAddress(String id) async {
    await ref.read(authProfileRepositoryProvider).deleteAddress(id);
    final current = state.value ?? const <UserAddress>[];
    state = AsyncData(current.where((item) => item.id != id).toList());
  }

  List<UserAddress> _sortDefaultFirst(List<UserAddress> input) {
    final list = List<UserAddress>.from(input);
    list.sort((a, b) {
      if (a.isDefault == b.isDefault) return 0;
      return a.isDefault ? -1 : 1;
    });
    return list;
  }
}

final addressBookControllerProvider =
    AsyncNotifierProvider<AddressBookController, List<UserAddress>>(
      AddressBookController.new,
    );

class RoleApplicationController extends AsyncNotifier<List<RoleApplication>> {
  @override
  Future<List<RoleApplication>> build() async {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return const [];
    }
    return ref.read(authProfileRepositoryProvider).getMyRoleApplications();
  }

  Future<void> reload() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(build);
  }

  Future<RoleApplication> submit({
    required String requestedRole,
    required Map<String, dynamic> portfolioPayload,
  }) async {
    final created = await ref
        .read(authProfileRepositoryProvider)
        .submitRoleApplication(
          requestedRole: requestedRole,
          portfolioPayload: portfolioPayload,
        );
    final current = state.value ?? const <RoleApplication>[];
    state = AsyncData([created, ...current]);
    return created;
  }
}

final roleApplicationControllerProvider =
    AsyncNotifierProvider<RoleApplicationController, List<RoleApplication>>(
      RoleApplicationController.new,
    );
