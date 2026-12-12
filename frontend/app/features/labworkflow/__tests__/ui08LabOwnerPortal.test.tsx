import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { iamApi } from "@/features/iam/api/iamApi";
import {
  labWorkflowApi,
  PREVIEW_INCOMING_ORDERS,
  PREVIEW_KANBAN_ROLLS,
  PREVIEW_KPI_SUMMARY,
} from "@/features/labworkflow/api/labWorkflowApi";
import { notificationApi } from "@/features/notification/api/notificationApi";
import { useActiveLabStore } from "@/features/labworkflow/hooks/useActiveLab";
import LabOwnerLayout from "@/layouts/LabOwnerLayout";
import LabPortalDashboardPage from "@/routes/lab-portal/dashboard";
import LabPortalOrdersPage from "@/routes/lab-portal/orders";
import { httpClient } from "@/shared/api/httpClient";
import { useAuthStore, type RoleCode } from "@/shared/stores/useAuthStore";

vi.mock("@/shared/hooks/useStompTopic", () => ({
  useStompTopic: vi.fn(),
}));

function renderWithRouter(ui: React.ReactNode, initialEntries: string[] = ["/lab-portal"]) {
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

function signIn(roles: RoleCode[]) {
  useAuthStore.getState().setAuth("jwt-lab-owner", {
    id: "lab-owner-01",
    email: "lab@analoghub.vn",
    fullName: "Chủ tiệm Saigon Analog",
    roles,
  });
}

describe("UI-08 Film Lab Owner Portal — Layout, KPI, Darkroom Kanban, QR Check-in & Orders", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useActiveLabStore.setState({ selectedLabId: null });
    vi.restoreAllMocks();
    vi.spyOn(iamApi, "getMyProfile").mockRejectedValue(new Error("mocked-in-unit-test"));
    vi.spyOn(notificationApi, "listMyNotifications").mockResolvedValue({
      unreadCount: 0,
      items: [],
      page: 0,
      size: 12,
      totalElements: 0,
      totalPages: 0,
    });
  });

  it("guards /lab-portal with RoleGuard (403 for CUSTOMER) and renders sidebar for LAB_OWNER", async () => {
    signIn(["CUSTOMER"]);
    const { unmount } = renderWithRouter(
      <Routes>
        <Route element={<LabOwnerLayout />}>
          <Route path="/lab-portal" element={<div>Lab Dashboard</div>} />
        </Route>
      </Routes>
    );

    expect(screen.getByText(/Lỗi 403/i)).toBeTruthy();
    expect(screen.queryByText("Lab Dashboard")).toBeNull();
    unmount();

    signIn(["LAB_OWNER"]);
    renderWithRouter(
      <Routes>
        <Route element={<LabOwnerLayout />}>
          <Route path="/lab-portal" element={<div>Lab Dashboard</div>} />
        </Route>
      </Routes>
    );

    expect(screen.getByText("Lab Dashboard")).toBeTruthy();
    expect(screen.getByRole("switch", { name: /Công tắc trạng thái đang nhận cuộn phim/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Chuyển về giao diện Khách hàng/i })).toBeTruthy();
  });

  it("renders 4 KPI cards & 5 Kanban columns, moves roll to next stage, handles QR check-in and blank-roll refund", async () => {
    signIn(["LAB_OWNER"]);
    vi.spyOn(labWorkflowApi, "getKpiSummary").mockResolvedValue(PREVIEW_KPI_SUMMARY);
    vi.spyOn(labWorkflowApi, "getKanbanRolls").mockResolvedValue(PREVIEW_KANBAN_ROLLS);
    const moveSpy = vi.spyOn(labWorkflowApi, "updateRollStage").mockResolvedValue({
      rollId: "roll-101",
      stage: "CHECKED_IN",
    });
    const qrSpy = vi.spyOn(labWorkflowApi, "qrCheckIn").mockResolvedValue({
      rollId: "roll-101",
      rollCode: "RL-2612-011",
      orderCode: "LAB-20261210-011",
      newStage: "CHECKED_IN",
      message: "Check-in thành công",
    });
    const blankSpy = vi.spyOn(labWorkflowApi, "reportBlankRoll").mockResolvedValue({
      rollId: "roll-103",
      refundedScanFeeVnd: 45000,
      status: "BLANK_ROLL_REFUNDED",
      message: "Đã hoàn 100% phí scan",
    });

    renderWithRouter(<LabPortalDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Doanh thu tháng")).toBeTruthy();
      expect(screen.getByText("Bảng Kanban Buồng tối (5 cuộn)")).toBeTruthy();
    });

    // Move first roll from AWAITING_FILM -> CHECKED_IN via quick action
    const checkInStageBtns = screen.getAllByRole("button", { name: /Check-in/i });
    const quickMoveBtn = checkInStageBtns.find((btn) => btn.textContent?.trim() === "Check-in");
    expect(quickMoveBtn).toBeTruthy();
    fireEvent.click(quickMoveBtn!);

    await waitFor(() => {
      expect(moveSpy).toHaveBeenCalledWith("saigon-analog-lab", "roll-101", "CHECKED_IN");
    });

    // Open QR Check-in modal and submit manual roll code
    fireEvent.click(screen.getByRole("button", { name: /Quét QR Check-in cuộn phim/i }));
    fireEvent.change(screen.getByLabelText(/Nhập mã QR \/ mã cuộn phim thủ công/i), {
      target: { value: "RL-2612-011" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận Check-in cuộn phim" }));

    await waitFor(() => {
      expect(qrSpy).toHaveBeenCalledWith("saigon-analog-lab", "RL-2612-011");
    });

    // Report blank roll on a DEVELOPING/SCANNING roll
    const blankBtns = screen.getAllByRole("button", { name: "Cuộn trắng" });
    fireEvent.click(blankBtns[0]);

    fireEvent.change(screen.getByLabelText(/Ghi chú kiểm tra buồng tối cho khách hàng/i), {
      target: { value: "Dải phim trong suốt hoàn toàn, số rìa Kodak bình thường." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận cuộn trắng & Hoàn phí scan/i }));

    await waitFor(() => {
      expect(blankSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("confirms and rejects incoming orders on /lab-portal/orders", async () => {
    signIn(["LAB_OWNER"]);
    vi.spyOn(labWorkflowApi, "getIncomingOrders").mockResolvedValue(PREVIEW_INCOMING_ORDERS);
    const confirmSpy = vi.spyOn(labWorkflowApi, "confirmOrder").mockResolvedValue({
      orderId: "ord-201",
      status: "IN_LAB_PROCESSING",
    });
    const rejectSpy = vi.spyOn(labWorkflowApi, "rejectOrder").mockResolvedValue({
      orderId: "ord-202",
      status: "REJECTED",
    });

    renderWithRouter(<LabPortalOrdersPage />, ["/lab-portal/orders"]);

    await waitFor(() => {
      expect(screen.getByText("LAB-20261211-021")).toBeTruthy();
    });

    const confirmButtons = screen.getAllByRole("button", { name: "Xác nhận" });
    fireEvent.click(confirmButtons[0]);

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith("saigon-analog-lab", "ord-201");
    });

    const rejectButtons = screen.getAllByRole("button", { name: "Từ chối đơn" });
    fireEvent.click(rejectButtons[0]);

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/i), {
      target: { value: "Bể hóa chất đang bảo trì đột xuất hôm nay." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận từ chối" }));

    await waitFor(() => {
      expect(rejectSpy).toHaveBeenCalledWith(
        "saigon-analog-lab",
        "ord-202",
        "Bể hóa chất đang bảo trì đột xuất hôm nay."
      );
    });
  });

  it("uses real lab UUID from user.labMemberships, allows switching branches, and posts qrTokenOrRollCode", async () => {
    const lab1 = "b0000001-0000-4000-8000-000000000002";
    const lab2 = "b0000001-0000-4000-8000-000000000017";
    useAuthStore.getState().setAuth("jwt-lab-real", {
      id: "a0000002-0000-4000-8000-000000000016",
      email: "thanhvien.0016@analoghub.vn",
      fullName: "Trịnh Anh Sơn",
      roles: ["CUSTOMER", "LAB_OWNER"],
      labMemberships: [
        { labId: lab1, labName: "LLab — Cơ sở Trần Hưng Đạo", memberRole: "TECHNICIAN" },
        { labId: lab2, labName: "Ảnh Màu Thảo Vy — Quận 6", memberRole: "OWNER" },
      ],
    });

    vi.spyOn(labWorkflowApi, "getKpiSummary").mockResolvedValue({
      ...PREVIEW_KPI_SUMMARY,
      labId: lab1,
      labName: "LLab — Cơ sở Trần Hưng Đạo",
    });
    const kanbanSpy = vi.spyOn(labWorkflowApi, "getKanbanRolls").mockResolvedValue([]);
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        code: "SUCCESS",
        message: "OK",
        data: {
          id: "8f4be2f6-97fa-49cf-aaf7-01454fa2d60b",
          orderId: "0bf0147d-eca2-4758-9536-c277ed1a9550",
          labId: lab1,
          rollCode: "ROLL-0BF0147D-01",
          status: "CHECKED_IN",
        },
      },
    } as never);

    renderWithRouter(
      <Routes>
        <Route element={<LabOwnerLayout />}>
          <Route path="/lab-portal" element={<LabPortalDashboardPage />} />
        </Route>
      </Routes>
    );

    await waitFor(() => {
      expect(kanbanSpy).toHaveBeenCalledWith(lab1);
      expect(screen.getByText(/LLab — Cơ sở Trần Hưng Đạo — Ca làm việc hôm nay/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Quét QR Check-in cuộn phim/i }));
    fireEvent.change(screen.getByLabelText(/Nhập mã QR \/ mã cuộn phim thủ công/i), {
      target: { value: "ORD-1797093695132-5A2B" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận Check-in cuộn phim" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        `/api/v1/my-labs/${lab1}/rolls/qr-checkin`,
        { qrTokenOrRollCode: "ORD-1797093695132-5A2B" }
      );
    });

    fireEvent.change(screen.getByLabelText("Chọn cơ sở Phòng Lab"), {
      target: { value: lab2 },
    });

    await waitFor(() => {
      expect(kanbanSpy).toHaveBeenCalledWith(lab2);
    });
  });
});
