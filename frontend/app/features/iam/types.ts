export interface StylePreferencesDto {
  favoriteFormats?: string[];
  favoriteProcesses?: string[];
  preferredColorTones?: string[];
  favoriteCameras?: string[];
  shootingLevel?: string;
}

export interface LabMembershipDto {
  labId: string;
  labName?: string | null;
  labSlug?: string | null;
  memberRole: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  phoneNumber?: string;
  fullName: string;
  avatarUrl?: string;
  accountStatus?: string;
  authProvider?: string;
  roles?: string[];
  labMemberships?: LabMembershipDto[] | null;
  stylePreferences?: StylePreferencesDto | null;
  createdAt?: string;
}

export interface UserProfileDto extends AuthUserDto {
  avatarKey?: string;
  updatedAt?: string;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken?: string;
  tokenType?: string;
  expiresInSeconds?: number;
  refreshExpiresInSeconds?: number;
  isNewUser?: boolean;
  user: AuthUserDto;
}

export interface LoginRequest {
  email: string;
  password: string;
  deviceInfo?: string;
}

export interface RegisterUserRequest {
  email: string;
  phoneNumber: string;
  password: string;
  fullName: string;
  stylePreferences?: StylePreferencesDto;
}

export interface GoogleOAuth2LoginRequest {
  idToken: string;
  deviceInfo?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface UpdateUserProfileRequest {
  fullName: string;
  phoneNumber: string;
  avatarKey?: string;
  stylePreferences?: StylePreferencesDto;
}

export interface UserAddressDto {
  id: string;
  userId?: string;
  recipientName: string;
  recipientPhone: string;
  fullAddress: string;
  wardCode: string;
  districtCode: string;
  provinceCode: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertUserAddressRequest {
  recipientName: string;
  recipientPhone: string;
  fullAddress: string;
  wardCode: string;
  districtCode: string;
  provinceCode: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
}

export type UpgradableRoleCode = "LAB_OWNER" | "EXPERT";
export type RoleApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface RoleApplicationDto {
  id: string;
  userId?: string;
  requestedRole: UpgradableRoleCode | string;
  portfolioPayload?: Record<string, unknown>;
  status: RoleApplicationStatus | string;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  createdAt?: string;
}

export interface SubmitRoleApplicationRequest {
  requestedRole: UpgradableRoleCode;
  portfolioPayload: Record<string, unknown>;
}
