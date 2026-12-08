import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { iamApi } from "@/features/iam/api/iamApi";
import { notificationApi } from "@/features/notification/api/notificationApi";
import ConsumerLayout from "@/layouts/ConsumerLayout";
import LoginPage from "@/routes/auth/login";
import RegisterPage from "@/routes/auth/register";
import { buildLoginRedirectUrl, RoleGuard } from "@/shared/components/auth/RoleGuard";
import { useAuthStore, type RoleCode } from "@/shared/stores/useAuthStore";

vi.mock("@/shared/hooks/useStompTopic", () => ({
  useStompTopic: vi.fn(),
}));

function renderWithRouter(ui: React.ReactNode, initialEntries: string[] = ["/"]) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

function signInAs(roles: RoleCode[]) {
  useAuthStore.getState().setAuth(
    "jwt-test-token",
    {
      id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
      email: "quochuy@analoghub.vn",
      fullName: "Nguyễn Quốc Huy",
      roles,
    },
    "rft-test-token"
  );
}

describe("UI-01 Shell, RoleGuard, Portal Switcher & Auth UX", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    useAuthStore.getState().logout();
    vi.restoreAllMocks();
  });

  it("buildLoginRedirectUrl preserves pathname and query string, and avoids looping on auth pages", () => {
    expect(buildLoginRedirectUrl("/labs/saigon-lab", "?tab=print&sort=price")).toBe(
      "/auth/login?redirect=%2Flabs%2Fsaigon-lab%3Ftab%3Dprint%26sort%3Dprice"
    );
    expect(buildLoginRedirectUrl("/auth/login", "?redirect=%2Fprofile")).toBe("/auth/login");
  });

  it("RoleGuard prompts unauthenticated users with login link preserving current URL redirect", () => {
    renderWithRouter(
      <Routes>
        <Route
          path="/lab-portal"
          element={
            <RoleGuard allowedRoles={["LAB_OWNER"]}>
              <div>Nội dung cổng Lab</div>
            </RoleGuard>
          }
        />
      </Routes>,
      ["/lab-portal?tab=kanban"]
    );

    expect(screen.getByText("Đăng nhập để tiếp tục")).toBeTruthy();
    expect(screen.queryByText("Nội dung cổng Lab")).toBeNull();

    const loginLink = screen.getByRole("link", { name: "Đăng nhập ngay" });
    expect(loginLink.getAttribute("href")).toBe(
      "/auth/login?redirect=%2Flab-portal%3Ftab%3Dkanban"
    );
  });

  it("RoleGuard renders friendly 403 page with Home link when user lacks required role", () => {
    signInAs(["CUSTOMER"]);

    const { container } = renderWithRouter(
      <Routes>
        <Route
          path="/admin"
          element={
            <RoleGuard allowedRoles={["ADMIN"]}>
              <div>Bảng điều hành Admin</div>
            </RoleGuard>
          }
        />
      </Routes>,
      ["/admin"]
    );

    expect(screen.getByText(/Lỗi 403/i)).toBeTruthy();
    expect(screen.getByText("Bạn chưa có quyền truy cập khu vực này")).toBeTruthy();
    expect(screen.queryByText("Bảng điều hành Admin")).toBeNull();

    const homeLink = screen.getByRole("link", { name: /Về trang chủ/i });
    expect(homeLink.getAttribute("href")).toBe("/");

    const text = container.textContent || "";
    expect(text).not.toContain("ROLE_CUSTOMER");
    expect(text).not.toContain("ROLE_ADMIN");
  });

  it("RoleGuard renders protected content when user holds allowed role (including ROLE_ prefix)", () => {
    signInAs(["ROLE_LAB_OWNER"]);

    renderWithRouter(
      <Routes>
        <Route
          path="/lab-portal"
          element={
            <RoleGuard allowedRoles={["LAB_OWNER"]}>
              <div>Bảng Kanban buồng tối</div>
            </RoleGuard>
          }
        />
      </Routes>,
      ["/lab-portal"]
    );

    expect(screen.getByText("Bảng Kanban buồng tối")).toBeTruthy();
  });

  it("ConsumerLayout preserves redirect query on login links and shows Portal Switcher per user roles", async () => {
    // 1) Unauthenticated on /labs?format=135
    const { unmount } = renderWithRouter(
      <Routes>
        <Route element={<ConsumerLayout />}>
          <Route path="/labs" element={<div>Danh sách Lab</div>} />
        </Route>
      </Routes>,
      ["/labs?format=135"]
    );

    const desktopLoginLink = screen.getByRole("link", { name: "Đăng nhập" });
    expect(desktopLoginLink.getAttribute("href")).toBe(
      "/auth/login?redirect=%2Flabs%3Fformat%3D135"
    );
    unmount();

    // 2) Authenticated multi-role user sees all 4 portals in account dropdown
    signInAs(["CUSTOMER", "LAB_OWNER", "ADMIN", "EXPERT", "DELIVERY_PARTNER"]);
    vi.spyOn(notificationApi, "listMyNotifications").mockResolvedValue({
      unreadCount: 0,
      items: [],
      page: 0,
      size: 12,
      totalElements: 0,
      totalPages: 0,
    });
    vi.spyOn(iamApi, "getMyProfile").mockResolvedValue({
      id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
      email: "quochuy@analoghub.vn",
      fullName: "Nguyễn Quốc Huy",
      roles: ["CUSTOMER", "LAB_OWNER", "ADMIN", "EXPERT", "DELIVERY_PARTNER"],
    });

    renderWithRouter(
      <Routes>
        <Route element={<ConsumerLayout />}>
          <Route path="/" element={<div>Trang chủ</div>} />
        </Route>
      </Routes>,
      ["/"]
    );

    fireEvent.click(screen.getByRole("button", { name: /Nguyễn Quốc Huy/i }));

    await waitFor(() => {
      expect(screen.getByText("Chuyển cổng làm việc")).toBeTruthy();
    });
    expect(screen.getByRole("link", { name: /Cổng Phòng Lab/i }).getAttribute("href")).toBe(
      "/lab-portal"
    );
    expect(screen.getByRole("link", { name: /Quản trị hệ thống/i }).getAttribute("href")).toBe(
      "/admin"
    );
    expect(screen.getByRole("link", { name: /Góc Chuyên gia/i }).getAttribute("href")).toBe(
      "/expert"
    );
    expect(screen.getByRole("link", { name: /Cổng Giao nhận/i }).getAttribute("href")).toBe(
      "/delivery"
    );
  });

  it("LoginPage opens forgot-password modal and submits password reset request", async () => {
    const resetSpy = vi.spyOn(iamApi, "requestPasswordReset").mockResolvedValue({
      message: "Hướng dẫn đặt lại mật khẩu đã được gửi.",
    });

    renderWithRouter(<LoginPage />, ["/auth/login?redirect=%2Forders-wallet"]);

    fireEvent.click(screen.getByRole("button", { name: "Quên mật khẩu?" }));
    expect(screen.getByText("Khôi phục mật khẩu")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Email tài khoản/i), {
      target: { value: "quochuy@analoghub.vn" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gửi hướng dẫn khôi phục" }));

    await waitFor(() => {
      expect(resetSpy).toHaveBeenCalledWith("quochuy@analoghub.vn");
      expect(screen.getByText("Hướng dẫn đặt lại mật khẩu đã được gửi.")).toBeTruthy();
    });
  });

  it("RegisterPage validates matching confirmPassword and required terms checkbox before calling API", async () => {
    const registerSpy = vi.spyOn(iamApi, "register").mockResolvedValue({
      accessToken: "jwt-new-01",
      refreshToken: "rft-new-01",
      user: {
        id: "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e",
        email: "quochuy@analoghub.vn",
        fullName: "Nguyễn Quốc Huy",
        phoneNumber: "0901234567",
        roles: ["ROLE_CUSTOMER"],
      },
    });

    renderWithRouter(<RegisterPage />, ["/auth/register"]);

    fireEvent.change(screen.getByLabelText(/Họ và tên/i), {
      target: { value: "Nguyễn Quốc Huy" },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại di động/i), {
      target: { value: "0901234567" },
    });
    fireEvent.change(screen.getByLabelText(/^Email/i), {
      target: { value: "quochuy@analoghub.vn" },
    });
    fireEvent.change(screen.getByPlaceholderText("Tạo mật khẩu an toàn"), {
      target: { value: "Analog@123" },
    });
    fireEvent.change(screen.getByPlaceholderText("Nhập lại mật khẩu của bạn"), {
      target: { value: "KhacMatKhau@123" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Tạo tài khoản" }));

    await waitFor(() => {
      expect(screen.getByText("Mật khẩu xác nhận không khớp")).toBeTruthy();
      expect(
        screen.getByText("Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo mật")
      ).toBeTruthy();
    });
    expect(registerSpy).not.toHaveBeenCalled();

    // Fix confirmPassword and check terms
    fireEvent.change(screen.getByPlaceholderText("Nhập lại mật khẩu của bạn"), {
      target: { value: "Analog@123" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Tạo tài khoản" }));

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledTimes(1);
    });

    const submittedPayload = registerSpy.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(submittedPayload.email).toBe("quochuy@analoghub.vn");
    expect(submittedPayload).not.toHaveProperty("confirmPassword");
    expect(submittedPayload).not.toHaveProperty("acceptTerms");
  });
});
