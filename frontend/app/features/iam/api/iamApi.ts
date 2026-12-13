import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import type { AuthUser, UserRole } from "@/shared/stores/useAuthStore";
import type {
  AuthTokenResponse,
  AuthUserDto,
  ChangePasswordRequest,
  GoogleOAuth2LoginRequest,
  LoginRequest,
  RegisterUserRequest,
  RoleApplicationDto,
  RoleApplicationStatus,
  SubmitRoleApplicationRequest,
  UpdateUserProfileRequest,
  UpsertUserAddressRequest,
  UserAddressDto,
  UserProfileDto,
} from "../types";

const STORAGE_PUBLIC_BASE = (
  import.meta.env.VITE_STORAGE_PUBLIC_BASE_URL ||
  "http://localhost:9000/analoghub-media"
).replace(/\/+$/, "");

export function resolveAvatarUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }
  return `${STORAGE_PUBLIC_BASE}/${trimmed.replace(/^\/+/, "")}`;
}

export function mapProfileToAuthUser(dto: AuthUserDto | UserProfileDto): AuthUser {
  const normalizedRoles: UserRole[] = (dto.roles || []).map((role) =>
    role.replace(/^ROLE_/, "")
  );

  return {
    id: dto.id,
    email: dto.email,
    fullName: dto.fullName,
    phoneNumber: dto.phoneNumber || undefined,
    avatarUrl: resolveAvatarUrl(dto.avatarUrl),
    stylePreferences: dto.stylePreferences || undefined,
    roles: normalizedRoles.length > 0 ? normalizedRoles : ["CUSTOMER"],
    labMemberships: dto.labMemberships ?? undefined,
  };
}

export const iamApi = {
  async login(payload: LoginRequest): Promise<AuthTokenResponse> {
    const { data } = await httpClient.post<ApiResponse<AuthTokenResponse>>(
      "/api/v1/auth/login",
      payload
    );
    return unwrapApiData(data);
  },

  async register(payload: RegisterUserRequest): Promise<AuthTokenResponse> {
    const { data } = await httpClient.post<ApiResponse<AuthTokenResponse>>(
      "/api/v1/auth/register",
      payload
    );
    return unwrapApiData(data);
  },

  async loginWithGoogle(payload: GoogleOAuth2LoginRequest): Promise<AuthTokenResponse> {
    const { data } = await httpClient.post<ApiResponse<AuthTokenResponse>>(
      "/api/v1/auth/oauth2/google",
      payload
    );
    return unwrapApiData(data);
  },

  async logout(refreshToken?: string | null): Promise<void> {
    await httpClient.post("/api/v1/auth/logout", refreshToken ? { refreshToken } : {});
  },

  async changePassword(payload: ChangePasswordRequest): Promise<void> {
    await httpClient.post("/api/v1/auth/change-password", payload);
  },

  async requestPasswordReset(email: string): Promise<{ message: string; fallback?: boolean }> {
    try {
      const { data } = await httpClient.post<ApiResponse<{ message?: string }>>(
        "/api/v1/auth/forgot-password",
        { email }
      );
      const unwrapped = unwrapApiData(data);
      return {
        message:
          unwrapped?.message ||
          "Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi tới hộp thư của bạn.",
      };
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      // TODO(backend-phase): Bỏ fallback khi AuthController mở endpoint POST /api/v1/auth/forgot-password.
      if (status === 404 || status === 405 || status === 501) {
        return {
          message:
            "Yêu cầu khôi phục mật khẩu đã được ghi nhận. Nếu email hợp lệ, hướng dẫn đặt lại mật khẩu sẽ được gửi trong ít phút.",
          fallback: true,
        };
      }
      throw error;
    }
  },

  async getMyProfile(): Promise<UserProfileDto> {
    const { data } = await httpClient.get<ApiResponse<UserProfileDto>>("/api/v1/users/me");
    return unwrapApiData(data);
  },

  async updateMyProfile(payload: UpdateUserProfileRequest): Promise<UserProfileDto> {
    const { data } = await httpClient.put<ApiResponse<UserProfileDto>>(
      "/api/v1/users/me",
      payload
    );
    return unwrapApiData(data);
  },

  async uploadMyAvatar(file: File): Promise<UserProfileDto> {
    const formData = new FormData();
    formData.append("file", file, file.name || "avatar.jpg");
    const { data } = await httpClient.post<ApiResponse<UserProfileDto>>(
      "/api/v1/users/me/avatar",
      formData
    );
    return unwrapApiData(data);
  },

  async getMyAddresses(): Promise<UserAddressDto[]> {
    const { data } = await httpClient.get<ApiResponse<UserAddressDto[]>>(
      "/api/v1/users/me/addresses"
    );
    return unwrapApiData(data) || [];
  },

  async createAddress(payload: UpsertUserAddressRequest): Promise<UserAddressDto> {
    const { data } = await httpClient.post<ApiResponse<UserAddressDto>>(
      "/api/v1/users/me/addresses",
      payload
    );
    return unwrapApiData(data);
  },

  async updateAddress(id: string, payload: UpsertUserAddressRequest): Promise<UserAddressDto> {
    const { data } = await httpClient.put<ApiResponse<UserAddressDto>>(
      `/api/v1/users/me/addresses/${id}`,
      payload
    );
    return unwrapApiData(data);
  },

  async deleteAddress(id: string): Promise<void> {
    await httpClient.delete(`/api/v1/users/me/addresses/${id}`);
  },

  async getMyRoleApplications(status?: RoleApplicationStatus): Promise<RoleApplicationDto[]> {
    const { data } = await httpClient.get<ApiResponse<RoleApplicationDto[]>>(
      "/api/v1/role-applications/me",
      { params: status ? { status } : undefined }
    );
    return unwrapApiData(data) || [];
  },

  async submitRoleApplication(
    payload: SubmitRoleApplicationRequest
  ): Promise<RoleApplicationDto> {
    const { data } = await httpClient.post<ApiResponse<RoleApplicationDto>>(
      "/api/v1/role-applications",
      payload
    );
    return unwrapApiData(data);
  },
};
