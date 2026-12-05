import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../../core/config/app_env.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/network/s3_upload_client.dart';
import '../models/auth_profile_models.dart';

/// Giao diện lấy Google `idToken` để dễ thay thế trong test và tương thích `google_sign_in` 7.x.
abstract class GoogleIdTokenSource {
  Future<String?> obtainIdToken();
  Future<void> signOut();
}

class DefaultGoogleIdTokenSource implements GoogleIdTokenSource {
  DefaultGoogleIdTokenSource({required this.serverClientId});

  final String serverClientId;
  bool _initialized = false;

  Future<void> _ensureInitialized() async {
    if (_initialized) return;
    await GoogleSignIn.instance.initialize(
      serverClientId: serverClientId.isNotEmpty ? serverClientId : null,
    );
    _initialized = true;
  }

  @override
  Future<String?> obtainIdToken() async {
    await _ensureInitialized();
    try {
      final account = await GoogleSignIn.instance.authenticate();
      return account.authentication.idToken;
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) {
        return null;
      }
      throw ApiException(
        code: 'GOOGLE_SIGN_IN_FAILED',
        message: 'Không thể đăng nhập bằng Google. Vui lòng thử lại.',
      );
    }
  }

  @override
  Future<void> signOut() async {
    if (!_initialized) return;
    try {
      await GoogleSignIn.instance.signOut();
    } catch (_) {
      // Bỏ qua lỗi sign-out SDK phía client khi đang đăng xuất.
    }
  }
}

class AuthProfileRepository {
  AuthProfileRepository({
    required this.dio,
    required this.s3UploadClient,
    required this.googleIdTokenSource,
  });

  final Dio dio;
  final S3UploadClient s3UploadClient;
  final GoogleIdTokenSource googleIdTokenSource;

  Future<AuthTokenPayload> login({
    required String email,
    required String password,
    String deviceInfo = 'AnalogHub Mobile',
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/auth/login',
      data: {
        'email': email.trim(),
        'password': password,
        'deviceInfo': deviceInfo,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => AuthTokenPayload.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<AuthTokenPayload> register({
    required String email,
    required String phoneNumber,
    required String password,
    required String fullName,
    StylePreferences? stylePreferences,
  }) async {
    final body = <String, dynamic>{
      'email': email.trim(),
      'phoneNumber': phoneNumber.trim(),
      'password': password,
      'fullName': fullName.trim(),
    };
    if (stylePreferences != null && !stylePreferences.isEmpty) {
      body['stylePreferences'] = stylePreferences.toJson();
    }
    final response = await dio.post<dynamic>('/api/v1/auth/register', data: body);
    return unwrapApiData(
      response.data,
      (raw) => AuthTokenPayload.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  /// Trả về `null` nếu người dùng chủ động hủy hộp thoại chọn tài khoản Google.
  Future<AuthTokenPayload?> loginWithGoogle({
    String deviceInfo = 'AnalogHub Mobile',
  }) async {
    final idToken = await googleIdTokenSource.obtainIdToken();
    if (idToken == null || idToken.isEmpty) {
      return null;
    }

    final response = await dio.post<dynamic>(
      '/api/v1/auth/oauth2/google',
      data: {'idToken': idToken, 'deviceInfo': deviceInfo},
    );
    return unwrapApiData(
      response.data,
      (raw) => AuthTokenPayload.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> forgotPassword({required String email}) async {
    await dio.post<dynamic>(
      '/api/v1/auth/forgot-password',
      data: {'email': email.trim()},
    );
  }

  Future<void> resetPassword({
    required String token,
    required String newPassword,
    required String confirmNewPassword,
  }) async {
    await dio.post<dynamic>(
      '/api/v1/auth/reset-password',
      data: {
        'token': token.trim(),
        'newPassword': newPassword,
        'confirmNewPassword': confirmNewPassword,
      },
    );
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
    required String confirmNewPassword,
  }) async {
    await dio.post<dynamic>(
      '/api/v1/auth/change-password',
      data: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
        'confirmNewPassword': confirmNewPassword,
      },
    );
  }

  Future<void> logout({String? refreshToken}) async {
    try {
      await dio.post<dynamic>(
        '/api/v1/auth/logout',
        data: refreshToken != null && refreshToken.isNotEmpty
            ? {'refreshToken': refreshToken}
            : <String, dynamic>{},
      );
    } finally {
      await googleIdTokenSource.signOut();
    }
  }

  Future<UserProfile> getMyProfile() async {
    final response = await dio.get<dynamic>('/api/v1/users/me');
    return unwrapApiData(
      response.data,
      (raw) => UserProfile.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<UserProfile> updateMyProfile({
    required String fullName,
    required String phoneNumber,
    String? avatarKey,
    StylePreferences? stylePreferences,
  }) async {
    final body = <String, dynamic>{
      'fullName': fullName.trim(),
      'phoneNumber': phoneNumber.trim(),
    };
    if (avatarKey != null && avatarKey.trim().isNotEmpty) {
      body['avatarKey'] = avatarKey.trim();
    }
    if (stylePreferences != null) {
      body['stylePreferences'] = stylePreferences.toJson();
    }

    final response = await dio.put<dynamic>('/api/v1/users/me', data: body);
    return unwrapApiData(
      response.data,
      (raw) => UserProfile.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  /// Upload ảnh đại diện chuẩn 3 bước S3 Presign:
  /// 1) `POST /api/v1/users/me/avatar/presign`
  /// 2) `PUT` thẳng lên S3/MinIO qua [S3UploadClient] (không gắn auth header)
  /// 3) `PUT /api/v1/users/me/avatar` xác nhận `avatarKey`
  Future<UserProfile> uploadAvatarWithPresign({
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    final presignResponse = await dio.post<dynamic>(
      '/api/v1/users/me/avatar/presign',
      data: {
        'fileName': fileName,
        'contentType': contentType,
        'fileSizeBytes': bytes.length,
      },
    );
    final presigned = unwrapApiData(
      presignResponse.data,
      (raw) =>
          PresignedAvatarUpload.fromJson(Map<String, dynamic>.from(raw as Map)),
    );

    await s3UploadClient.uploadBytesToPresignedUrl(
      uploadUrl: presigned.uploadPutUrl,
      bytes: bytes,
      contentType: contentType,
    );

    final confirmResponse = await dio.put<dynamic>(
      '/api/v1/users/me/avatar',
      data: {'avatarKey': presigned.objectKey},
    );
    return unwrapApiData(
      confirmResponse.data,
      (raw) => UserProfile.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  /// Tải nhanh thống kê hồ sơ (Cuộn phim / Số dư ví / Đơn hàng), không làm lỗi màn Hồ sơ nếu 1 nguồn lỗi.
  Future<ProfileQuickStats> getProfileQuickStats() async {
    final results = await Future.wait([
      _fetchRollCountSafe(),
      _fetchWalletBalanceSafe(),
      _fetchOrderCountSafe(),
    ]);
    return ProfileQuickStats(
      rollCount: results[0].toInt(),
      walletBalanceVnd: results[1],
      orderCount: results[2].toInt(),
    );
  }

  Future<num> _fetchRollCountSafe() async {
    try {
      final res = await dio.get<dynamic>(
        '/api/v1/archive/rolls',
        queryParameters: {'page': 0, 'size': 1},
      );
      final data = unwrapApiData<dynamic>(res.data);
      if (data is Map) {
        final total = data['totalElements'];
        if (total is num) return total;
        final items = data['items'] ?? data['content'];
        if (items is List) return items.length;
      } else if (data is List) {
        return data.length;
      }
    } catch (_) {}
    return 0;
  }

  Future<num> _fetchWalletBalanceSafe() async {
    try {
      final res = await dio.get<dynamic>('/api/v1/wallets/me');
      final data = unwrapApiData<dynamic>(res.data);
      if (data is Map) {
        final balance =
            data['availableBalanceVnd'] ?? data['availableBalance'] ?? 0;
        if (balance is num) return balance;
        if (balance is String) return num.tryParse(balance) ?? 0;
      }
    } catch (_) {}
    return 0;
  }

  Future<num> _fetchOrderCountSafe() async {
    try {
      final res = await dio.get<dynamic>(
        '/api/v1/bookings/orders/me',
        queryParameters: {'page': 0, 'size': 1},
      );
      final data = unwrapApiData<dynamic>(res.data);
      if (data is Map) {
        final total = data['totalElements'];
        if (total is num) return total;
        final items = data['items'] ?? data['content'];
        if (items is List) return items.length;
      } else if (data is List) {
        return data.length;
      }
    } catch (_) {}
    return 0;
  }

  // --- Sổ địa chỉ nhận & trả phim ---

  Future<List<UserAddress>> getMyAddresses() async {
    final response = await dio.get<dynamic>('/api/v1/users/me/addresses');
    final data = unwrapApiData<dynamic>(response.data);
    if (data is List) {
      return data
          .whereType<Map>()
          .map((item) => UserAddress.fromJson(Map<String, dynamic>.from(item)))
          .toList();
    }
    return const [];
  }

  Future<UserAddress> createAddress(UpsertAddressPayload payload) async {
    final response = await dio.post<dynamic>(
      '/api/v1/users/me/addresses',
      data: payload.toJson(),
    );
    return unwrapApiData(
      response.data,
      (raw) => UserAddress.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<UserAddress> updateAddress(
    String id,
    UpsertAddressPayload payload,
  ) async {
    final response = await dio.put<dynamic>(
      '/api/v1/users/me/addresses/$id',
      data: payload.toJson(),
    );
    return unwrapApiData(
      response.data,
      (raw) => UserAddress.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> deleteAddress(String id) async {
    await dio.delete<dynamic>('/api/v1/users/me/addresses/$id');
  }

  // --- Hồ sơ nâng vai trò ---

  Future<List<RoleApplication>> getMyRoleApplications({String? status}) async {
    final response = await dio.get<dynamic>(
      '/api/v1/role-applications/me',
      queryParameters: status != null ? {'status': status} : null,
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is List) {
      return data
          .whereType<Map>()
          .map(
            (item) => RoleApplication.fromJson(Map<String, dynamic>.from(item)),
          )
          .toList();
    }
    return const [];
  }

  Future<RoleApplication> submitRoleApplication({
    required String requestedRole,
    required Map<String, dynamic> portfolioPayload,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/role-applications',
      data: {
        'requestedRole': requestedRole,
        'portfolioPayload': portfolioPayload,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => RoleApplication.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }
}

final googleIdTokenSourceProvider = Provider<GoogleIdTokenSource>((ref) {
  final env = ref.watch(appEnvProvider);
  return DefaultGoogleIdTokenSource(serverClientId: env.googleServerClientId);
});

final authProfileRepositoryProvider = Provider<AuthProfileRepository>((ref) {
  return AuthProfileRepository(
    dio: ref.watch(dioProvider),
    s3UploadClient: ref.watch(s3UploadClientProvider),
    googleIdTokenSource: ref.watch(googleIdTokenSourceProvider),
  );
});
