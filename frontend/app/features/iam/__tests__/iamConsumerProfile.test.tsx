import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iamApi, resolveAvatarUrl } from "@/features/iam/api/iamApi";
import { AddressBookSection } from "@/features/iam/components/AddressBookSection";
import { GoogleAuthButton } from "@/features/iam/components/GoogleAuthButton";
import { PersonalInfoCard } from "@/features/iam/components/PersonalInfoCard";
import type { UserAddressDto, UserProfileDto } from "@/features/iam/types";
import { buildGoogleOAuthRedirectUrl } from "@/features/iam/utils/googleOAuth";
import GoogleCallbackPage from "@/routes/auth/google-callback";
import LoginPage from "@/routes/auth/login";
import { useAuthStore } from "@/shared/stores/useAuthStore";

function createTestWrapper(children: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Part 2 IAM Consumer UX, Google OIDC Redirect & Privacy", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    useAuthStore.getState().logout();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renders PersonalInfoCard cleanly without exposing userId, accountStatus, authProvider, or raw roles", () => {
    const profile: UserProfileDto = {
      id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
      email: "minh.anh@analoghub.vn",
      phoneNumber: "0901234567",
      fullName: "Nguyễn Minh Anh",
      avatarKey: "public/avatars/minh-anh.webp",
      accountStatus: "ACTIVE",
      authProvider: "LOCAL",
      roles: ["ROLE_CUSTOMER"],
      createdAt: "2026-05-10T08:00:00Z",
    };

    const { container } = render(createTestWrapper(<PersonalInfoCard profile={profile} />));

    expect(screen.getByText("Nguyễn Minh Anh")).toBeTruthy();
    expect(screen.getByDisplayValue("0901234567")).toBeTruthy();
    expect(screen.getByText(/Thành viên từ thg/i)).toBeTruthy();

    const fullText = container.textContent || "";
    expect(fullText).not.toContain("0192e8f0");
    expect(fullText).not.toContain("ACTIVE");
    expect(fullText).not.toContain("LOCAL");
    expect(fullText).not.toContain("ROLE_CUSTOMER");
    expect(fullText).not.toContain("public/avatars");
  });

  it("renders AddressBookSection with natural Vietnamese area names and hides numeric codes and lat/lng", async () => {
    const addresses: UserAddressDto[] = [
      {
        id: "addr-1",
        recipientName: "Nguyễn Minh Anh",
        recipientPhone: "0901234567",
        fullAddress: "142 Nguyễn Thị Minh Khai",
        provinceCode: "79",
        districtCode: "760",
        wardCode: "26734",
        latitude: 10.7769,
        longitude: 106.7009,
        isDefault: true,
      },
    ];

    vi.spyOn(iamApi, "getMyAddresses").mockResolvedValue(addresses);

    const { container } = render(createTestWrapper(<AddressBookSection />));

    await waitFor(() => {
      expect(screen.getByText("Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh")).toBeTruthy();
    });

    expect(screen.getByText("Mặc định")).toBeTruthy();
    const fullText = container.textContent || "";
    expect(fullText).not.toContain("26734");
    expect(fullText).not.toContain("10.7769");
    expect(fullText).not.toContain("106.7009");
  });

  it("validates LoginPage email format and stores consumer session upon valid login", async () => {
    const loginSpy = vi.spyOn(iamApi, "login").mockResolvedValue({
      accessToken: "jwt-consumer-01",
      refreshToken: "rft-consumer-01",
      user: {
        id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
        email: "minh.anh@analoghub.vn",
        fullName: "Nguyễn Minh Anh",
        phoneNumber: "0901234567",
        roles: ["ROLE_CUSTOMER"],
      },
    });

    render(createTestWrapper(<LoginPage />));

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: "invalid-email" } });
    fireEvent.change(screen.getByPlaceholderText("Nhập mật khẩu của bạn"), {
      target: { value: "Secret@123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));

    await waitFor(() => {
      expect(screen.getByText("Email chưa đúng định dạng")).toBeTruthy();
    });
    expect(loginSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: "minh.anh@analoghub.vn" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledTimes(1);
    });

    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.fullName).toBe("Nguyễn Minh Anh");
    expect(useAuthStore.getState().user?.roles).toEqual(["CUSTOMER"]);
  });

  it("renders aligned GoogleAuthButton and builds a valid Google OIDC redirect URL with stored state", () => {
    render(createTestWrapper(<GoogleAuthButton redirectTarget="/profile" />));

    const btn = screen.getByRole("button", { name: "Tiếp tục với Google" });
    const svg = btn.querySelector("svg");
    const labelSpan = screen.getByText("Tiếp tục với Google");

    expect(svg).toBeTruthy();
    expect(svg?.parentElement?.className).toContain("inline-flex");
    expect(labelSpan.className).toContain("inline-flex");

    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "1234567890-test.apps.googleusercontent.com");
    vi.stubEnv("VITE_GOOGLE_REDIRECT_URI", "http://localhost:3000/auth/google/callback");

    const redirectUrl = buildGoogleOAuthRedirectUrl("/profile");
    const parsed = new URL(redirectUrl);

    expect(parsed.origin + parsed.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(parsed.searchParams.get("response_type")).toBe("id_token");
    expect(parsed.searchParams.get("scope")).toBe("openid email profile");
    expect(parsed.searchParams.get("client_id")).toBe("1234567890-test.apps.googleusercontent.com");
    expect(parsed.searchParams.get("redirect_uri")).toContain("/auth/google/callback");

    const savedStateRaw = window.sessionStorage.getItem("analoghub_google_oauth_state");
    expect(savedStateRaw).toBeTruthy();
    const savedState = JSON.parse(savedStateRaw!);
    expect(savedState.state).toBe(parsed.searchParams.get("state"));
    expect(savedState.redirectTarget).toBe("/profile");
  });

  it("automatically extracts Google id_token on /auth/google/callback and authenticates with backend", async () => {
    window.sessionStorage.setItem(
      "analoghub_google_oauth_state",
      JSON.stringify({ state: "state-123", redirectTarget: "/profile" })
    );
    window.history.replaceState(
      null,
      "",
      "/auth/google/callback#state=state-123&id_token=google.mock.idtoken"
    );

    const googleLoginSpy = vi.spyOn(iamApi, "loginWithGoogle").mockResolvedValue({
      accessToken: "jwt-google-01",
      refreshToken: "rft-google-01",
      isNewUser: false,
      user: {
        id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c99",
        email: "huy.analog@gmail.com",
        fullName: "Gia Huy",
        roles: ["CUSTOMER"],
      },
    });

    render(createTestWrapper(<GoogleCallbackPage />));

    await waitFor(() => {
      expect(googleLoginSpy).toHaveBeenCalledWith(
        expect.objectContaining({ idToken: "google.mock.idtoken" })
      );
    });

    await waitFor(() => {
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().user?.email).toBe("huy.analog@gmail.com");
    });
  });

  it("resolves S3 avatar keys to public MinIO URLs and opens AvatarCropModal when selecting a photo", async () => {
    expect(resolveAvatarUrl("public/avatars/user-1/pic.jpg")).toBe(
      "http://localhost:9000/analoghub-media/public/avatars/user-1/pic.jpg"
    );
    expect(resolveAvatarUrl("https://lh3.googleusercontent.com/a/photo")).toBe(
      "https://lh3.googleusercontent.com/a/photo"
    );

    if (!URL.createObjectURL) {
      Object.defineProperty(URL, "createObjectURL", {
        writable: true,
        value: vi.fn(() => "blob:http://localhost:5173/mock-avatar"),
      });
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue(
        "blob:http://localhost:5173/mock-avatar"
      );
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", {
        writable: true,
        value: vi.fn(),
      });
    }

    const profile: UserProfileDto = {
      id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
      email: "minh.anh@analoghub.vn",
      phoneNumber: "0901234567",
      fullName: "Nguyễn Minh Anh",
      avatarUrl: "public/avatars/0192/pic.jpg",
      roles: ["CUSTOMER"],
    };

    const { container } = render(createTestWrapper(<PersonalInfoCard profile={profile} />));

    const avatarImg = screen.getByAltText("Nguyễn Minh Anh") as HTMLImageElement;
    expect(avatarImg.src).toBe(
      "http://localhost:9000/analoghub-media/public/avatars/0192/pic.jpg"
    );

    expect(
      screen.getByRole("button", { name: "Thay đổi ảnh đại diện" })
    ).toBeTruthy();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const mockFile = new File(["fake-image"], "portrait.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText("Chỉnh khung ảnh đại diện")).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Lưu làm ảnh đại diện" })
      ).toBeTruthy();
    });
  });
});
