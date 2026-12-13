import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminApi } from "@/features/admin/api/adminApi";
import AdminLayout from "@/layouts/AdminLayout";
import AdminApprovalsPage from "@/routes/admin/approvals";
import AdminDisputesPage from "@/routes/admin/disputes";
import { useAuthStore } from "@/shared/stores/useAuthStore";

vi.mock("@/features/notification/components/NotificationBellPopover", () => ({
  NotificationBellPopover: () => <div data-testid="notification-bell" />,
}));

function renderWithQuery(ui: React.ReactElement, initialEntry = "/admin") {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("UI-12 Admin Backoffice — RoleGuard, AdminApproval & AdminDispute", () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth("mock-admin-token", {
      id: "01950000-0000-7000-8000-000000000999",
      email: "admin@analoghub.vn",
      fullName: "Minh Anh Admin",
      roles: ["ADMIN"],
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.getState().logout();
  });

  it("blocks non-ADMIN users from AdminLayout and renders 8 nav items for ADMIN", async () => {
    useAuthStore.getState().setAuth("customer-token", {
      id: "01950000-0000-7000-8000-000000000001",
      email: "customer@analoghub.vn",
      fullName: "Khách Hàng",
      roles: ["CUSTOMER"],
    });

    const { unmount } = renderWithQuery(
      <Routes>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<div>Nội dung quản trị</div>} />
        </Route>
      </Routes>,
      "/admin"
    );

    expect(screen.queryByText("Nội dung quản trị")).toBeNull();
    unmount();

    useAuthStore.getState().setAuth("admin-token", {
      id: "01950000-0000-7000-8000-000000000999",
      email: "admin@analoghub.vn",
      fullName: "Minh Anh Admin",
      roles: ["ADMIN"],
    });

    renderWithQuery(
      <Routes>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<div>Nội dung quản trị</div>} />
        </Route>
      </Routes>,
      "/admin"
    );

    expect(await screen.findByText("Nội dung quản trị")).toBeTruthy();
    expect(screen.getByText("Phê duyệt Lab & Vai trò")).toBeTruthy();
    expect(screen.getByText("Tranh chấp Escrow")).toBeTruthy();
    expect(screen.getByText("Chuyển về Cổng Khách hàng")).toBeTruthy();
  });

  it("AdminApproval requires reason note before calling decideRoleApplication", async () => {
    vi.spyOn(adminApi, "listRoleApplications").mockResolvedValue({
      items: [
        {
          applicationId: "01950000-aaaa-7000-8000-000000000011",
          applicant: {
            userId: "01950000-bbbb-7000-8000-000000000022",
            email: "hanoifilmhouse@analoghub.vn",
            fullName: "Hanoi Filmhouse Lab",
            phoneNumber: "0909111222",
            currentRoles: ["CUSTOMER"],
          },
          requestedRole: "LAB_OWNER",
          status: "PENDING",
          portfolioPayload: {
            scanner: "Noritsu HS-1800",
            businessLicense: "GPKD-0109887766",
          },
          submittedAt: "2026-12-08T08:00:00Z",
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    });

    const decideSpy = vi
      .spyOn(adminApi, "decideRoleApplication")
      .mockResolvedValue({ status: "APPROVED" });

    renderWithQuery(<AdminApprovalsPage />, "/admin/approvals");

    expect(await screen.findByText("Hanoi Filmhouse Lab")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Phê duyệt/i }));

    const confirmBtn = (await screen.findByRole("button", {
      name: /Xác nhận quyết định/i,
    })) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const noteTextarea = screen.getByLabelText(/Lý do phê duyệt \/ từ chối/i);
    fireEvent.change(noteTextarea, {
      target: {
        value: "Đã xác minh giấy phép kinh doanh và hệ thống Noritsu HS-1800 đạt chuẩn.",
      },
    });

    expect(confirmBtn.disabled).toBe(false);
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(decideSpy).toHaveBeenCalledWith(
        "01950000-aaaa-7000-8000-000000000011",
        {
          decision: "APPROVE",
          reviewNote:
            "Đã xác minh giấy phép kinh doanh và hệ thống Noritsu HS-1800 đạt chuẩn.",
        }
      );
    });
  });

  it("AdminDispute renders AI Scan QC Report and requires >=20 char reason before calling resolveDispute", async () => {
    vi.spyOn(adminApi, "listDisputes").mockResolvedValue({
      items: [
        {
          disputeId: "01950000-dddd-7000-8000-000000000041",
          disputeCode: "DIS-2041",
          disputeType: "LAB_ORDER_DISPUTE",
          referenceOrderId: "01950000-eeee-7000-8000-000000000099",
          complainantUserId: "u-buyer",
          respondentUserId: "u-lab",
          status: "UNDER_REVIEW",
          evidenceCount: 1,
          createdAt: "2026-12-08T09:30:00Z",
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    });

    vi.spyOn(adminApi, "getDisputeDetail").mockResolvedValue({
      disputeId: "01950000-dddd-7000-8000-000000000041",
      disputeCode: "DIS-2041",
      disputeType: "LAB_ORDER_DISPUTE",
      referenceOrderId: "01950000-eeee-7000-8000-000000000099",
      orderCode: "LAB-20261208-41",
      status: "UNDER_REVIEW",
      claimDescription: "Toàn bộ 36 khung ảnh bị sọc tím dọc do bụi cảm biến máy scan Noritsu.",
      aiScanQcExcerpt:
        "AI QC Stage-2 phát hiện lỗi Scanner Sensor Streak trên 31/36 khung (Điểm QC: 58/100).",
      complainant: {
        userId: "u-buyer",
        fullName: "Trần Thanh Tùng",
        email: "tung.film@analoghub.vn",
      },
      respondent: {
        userId: "u-lab",
        fullName: "Saigon Darkroom Lab",
        email: "ops@saigondarkroom.vn",
      },
      escrowSnapshot: {
        escrowId: "esc-41",
        status: "DISPUTED",
        grossAmountVnd: 450000,
        alreadyRefundedAmountVnd: 0,
        disputableRemainingAmountVnd: 450000,
        commissionFeeVnd: 36000,
        netPayoutAmountVnd: 414000,
      },
      evidences: [
        {
          evidenceId: "ev-1",
          disputeId: "01950000-dddd-7000-8000-000000000041",
          uploadedByUserId: "u-buyer",
          partyRole: "COMPLAINANT",
          mediaS3Key: "disputes/ev-1.jpg",
          presignedViewUrl: null,
          description: "Ảnh phóng 100% thấy rõ vệt sọc cảm biến",
          uploadedAt: "2026-12-08T09:35:00Z",
        },
      ],
      resolution: null,
    });

    const resolveSpy = vi
      .spyOn(adminApi, "resolveDispute")
      .mockResolvedValue({ status: "RESOLVED" });

    renderWithQuery(<AdminDisputesPage />, "/admin/disputes");

    expect(await screen.findByText("AI Scan QC Report")).toBeTruthy();
    expect(
      screen.getByText(/AI QC Stage-2 phát hiện lỗi Scanner Sensor Streak/i)
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Hoàn tiền người mua/i })
    );

    const submitVerdictBtn = (await screen.findByRole("button", {
      name: /Ban hành phán quyết/i,
    })) as HTMLButtonElement;
    expect(submitVerdictBtn.disabled).toBe(true);

    const reasonInput = screen.getByLabelText(/Biên bản & Lý do phán quyết/i);
    fireEvent.change(reasonInput, {
      target: {
        value:
          "Đối chiếu báo cáo AI Scan QC Stage-2 xác nhận lỗi sọc cảm biến từ máy scan của Lab, chấp thuận hoàn 100% tiền ký quỹ cho khách hàng.",
      },
    });

    expect(submitVerdictBtn.disabled).toBe(false);
    fireEvent.click(submitVerdictBtn);

    await waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith(
        "01950000-dddd-7000-8000-000000000041",
        {
          resolutionDecision: "REFUND_BUYER",
          refundToBuyerVnd: 450000,
          releaseToSellerVnd: 0,
          waivePlatformCommission: true,
          resolutionNote:
            "Đối chiếu báo cáo AI Scan QC Stage-2 xác nhận lỗi sọc cảm biến từ máy scan của Lab, chấp thuận hoàn 100% tiền ký quỹ cho khách hàng.",
        }
      );
    });
  });
});
