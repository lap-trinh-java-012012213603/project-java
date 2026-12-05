import '../../../core/storage/auth_session.dart';

class StylePreferences {
  const StylePreferences({
    this.favoriteFormats = const [],
    this.favoriteProcesses = const [],
    this.preferredColorTones = const [],
    this.favoriteCameras = const [],
    this.shootingLevel,
  });

  final List<String> favoriteFormats;
  final List<String> favoriteProcesses;
  final List<String> preferredColorTones;
  final List<String> favoriteCameras;
  final String? shootingLevel;

  bool get isEmpty =>
      favoriteFormats.isEmpty &&
      favoriteProcesses.isEmpty &&
      preferredColorTones.isEmpty &&
      favoriteCameras.isEmpty &&
      (shootingLevel == null || shootingLevel!.trim().isEmpty);

  Map<String, dynamic> toJson() {
    final map = <String, dynamic>{};
    if (favoriteFormats.isNotEmpty) map['favoriteFormats'] = favoriteFormats;
    if (favoriteProcesses.isNotEmpty) {
      map['favoriteProcesses'] = favoriteProcesses;
    }
    if (preferredColorTones.isNotEmpty) {
      map['preferredColorTones'] = preferredColorTones;
    }
    if (favoriteCameras.isNotEmpty) map['favoriteCameras'] = favoriteCameras;
    if (shootingLevel != null && shootingLevel!.trim().isNotEmpty) {
      map['shootingLevel'] = shootingLevel!.trim();
    }
    return map;
  }

  factory StylePreferences.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const StylePreferences();
    return StylePreferences(
      favoriteFormats: _toStringList(json['favoriteFormats']),
      favoriteProcesses: _toStringList(json['favoriteProcesses']),
      preferredColorTones: _toStringList(json['preferredColorTones']),
      favoriteCameras: _toStringList(json['favoriteCameras']),
      shootingLevel: json['shootingLevel']?.toString(),
    );
  }

  static List<String> _toStringList(dynamic raw) {
    if (raw is! List) return const [];
    return raw
        .where((item) => item != null && item.toString().trim().isNotEmpty)
        .map((item) => item.toString().trim())
        .toList();
  }
}

class UserProfile {
  const UserProfile({
    required this.id,
    required this.email,
    required this.fullName,
    required this.roles,
    this.phoneNumber,
    this.avatarKey,
    this.avatarUrl,
    this.authProvider,
    this.stylePreferences = const StylePreferences(),
    this.createdAt,
  });

  final String id;
  final String email;
  final String fullName;
  final Set<String> roles;
  final String? phoneNumber;
  final String? avatarKey;
  final String? avatarUrl;
  final String? authProvider;
  final StylePreferences stylePreferences;
  final String? createdAt;

  bool get isDeliveryPartner => roles.contains(UserRoles.deliveryPartner);

  SessionUser toSessionUser() {
    return SessionUser(
      id: id,
      email: email,
      fullName: fullName,
      roles: roles.isEmpty ? const {UserRoles.customer} : roles,
      phoneNumber: phoneNumber,
      avatarUrl: avatarUrl,
    );
  }

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    final rawRoles = json['roles'];
    final parsedRoles = <String>{};
    if (rawRoles is List) {
      for (final item in rawRoles) {
        if (item != null) {
          parsedRoles.add(item.toString().replaceFirst(RegExp(r'^ROLE_'), ''));
        }
      }
    }
    if (parsedRoles.isEmpty) {
      parsedRoles.add(UserRoles.customer);
    }

    final rawPrefs = json['stylePreferences'];
    return UserProfile(
      id: (json['id'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      fullName: (json['fullName'] ?? '').toString(),
      roles: parsedRoles,
      phoneNumber: json['phoneNumber']?.toString(),
      avatarKey: json['avatarKey']?.toString(),
      avatarUrl: json['avatarUrl']?.toString(),
      authProvider: json['authProvider']?.toString(),
      stylePreferences: rawPrefs is Map<String, dynamic>
          ? StylePreferences.fromJson(rawPrefs)
          : rawPrefs is Map
          ? StylePreferences.fromJson(Map<String, dynamic>.from(rawPrefs))
          : const StylePreferences(),
      createdAt: json['createdAt']?.toString(),
    );
  }
}

class AuthTokenPayload {
  const AuthTokenPayload({
    required this.accessToken,
    required this.user,
    this.refreshToken,
    this.isNewUser = false,
  });

  final String accessToken;
  final String? refreshToken;
  final UserProfile user;
  final bool isNewUser;

  factory AuthTokenPayload.fromJson(Map<String, dynamic> json) {
    final rawUser = json['user'];
    final userMap = rawUser is Map<String, dynamic>
        ? rawUser
        : rawUser is Map
        ? Map<String, dynamic>.from(rawUser)
        : <String, dynamic>{};

    return AuthTokenPayload(
      accessToken: (json['accessToken'] ?? '').toString(),
      refreshToken: json['refreshToken']?.toString(),
      isNewUser: json['isNewUser'] == true,
      user: UserProfile.fromJson(userMap),
    );
  }
}

class PresignedAvatarUpload {
  const PresignedAvatarUpload({
    required this.objectKey,
    required this.uploadPutUrl,
    this.publicPreviewUrl,
  });

  final String objectKey;
  final String uploadPutUrl;
  final String? publicPreviewUrl;

  factory PresignedAvatarUpload.fromJson(Map<String, dynamic> json) {
    return PresignedAvatarUpload(
      objectKey: (json['objectKey'] ?? json['avatarKey'] ?? '').toString(),
      uploadPutUrl: (json['uploadPutUrl'] ?? json['uploadUrl'] ?? '')
          .toString(),
      publicPreviewUrl: json['publicPreviewUrl']?.toString(),
    );
  }
}

class ProfileQuickStats {
  const ProfileQuickStats({
    this.rollCount = 0,
    this.walletBalanceVnd = 0,
    this.orderCount = 0,
  });

  final int rollCount;
  final num walletBalanceVnd;
  final int orderCount;
}

class UserAddress {
  const UserAddress({
    required this.id,
    required this.recipientName,
    required this.recipientPhone,
    required this.fullAddress,
    required this.wardCode,
    required this.districtCode,
    required this.provinceCode,
    required this.isDefault,
    this.latitude,
    this.longitude,
  });

  final String id;
  final String recipientName;
  final String recipientPhone;
  final String fullAddress;
  final String wardCode;
  final String districtCode;
  final String provinceCode;
  final bool isDefault;
  final double? latitude;
  final double? longitude;

  factory UserAddress.fromJson(Map<String, dynamic> json) {
    return UserAddress(
      id: (json['id'] ?? '').toString(),
      recipientName: (json['recipientName'] ?? '').toString(),
      recipientPhone: (json['recipientPhone'] ?? '').toString(),
      fullAddress: (json['fullAddress'] ?? '').toString(),
      wardCode: (json['wardCode'] ?? '').toString(),
      districtCode: (json['districtCode'] ?? '').toString(),
      provinceCode: (json['provinceCode'] ?? '').toString(),
      isDefault: json['isDefault'] == true,
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
    );
  }

  UpsertAddressPayload toUpsertPayload({bool? isDefaultOverride}) {
    return UpsertAddressPayload(
      recipientName: recipientName,
      recipientPhone: recipientPhone,
      fullAddress: fullAddress,
      wardCode: wardCode,
      districtCode: districtCode,
      provinceCode: provinceCode,
      latitude: latitude,
      longitude: longitude,
      isDefault: isDefaultOverride ?? isDefault,
    );
  }
}

class UpsertAddressPayload {
  const UpsertAddressPayload({
    required this.recipientName,
    required this.recipientPhone,
    required this.fullAddress,
    required this.wardCode,
    required this.districtCode,
    required this.provinceCode,
    required this.isDefault,
    this.latitude,
    this.longitude,
  });

  final String recipientName;
  final String recipientPhone;
  final String fullAddress;
  final String wardCode;
  final String districtCode;
  final String provinceCode;
  final double? latitude;
  final double? longitude;
  final bool isDefault;

  Map<String, dynamic> toJson() => {
    'recipientName': recipientName.trim(),
    'recipientPhone': recipientPhone.trim(),
    'fullAddress': fullAddress.trim(),
    'wardCode': wardCode,
    'districtCode': districtCode,
    'provinceCode': provinceCode,
    'latitude': ?latitude,
    'longitude': ?longitude,
    'isDefault': isDefault,
  };
}

class RoleApplication {
  const RoleApplication({
    required this.id,
    required this.requestedRole,
    required this.status,
    this.reviewNote,
    this.createdAt,
    this.reviewedAt,
    this.portfolioPayload = const {},
  });

  final String id;
  final String requestedRole;
  final String status;
  final String? reviewNote;
  final String? createdAt;
  final String? reviewedAt;
  final Map<String, dynamic> portfolioPayload;

  factory RoleApplication.fromJson(Map<String, dynamic> json) {
    final rawPayload = json['portfolioPayload'];
    return RoleApplication(
      id: (json['id'] ?? '').toString(),
      requestedRole: (json['requestedRole'] ?? '').toString(),
      status: (json['status'] ?? 'PENDING').toString(),
      reviewNote: json['reviewNote']?.toString(),
      createdAt: json['createdAt']?.toString(),
      reviewedAt: json['reviewedAt']?.toString(),
      portfolioPayload: rawPayload is Map
          ? Map<String, dynamic>.from(rawPayload)
          : const {},
    );
  }
}
