import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deliveryApi } from "@/features/delivery/api/deliveryApi";
import DeliveryLayout from "@/layouts/DeliveryLayout";
import DeliveryPartnerPwaPage from "@/routes/delivery/index";
import { useAuthStore } from "@/shared/stores/useAuthStore";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

describe("UI-11 Mobile-First Delivery Partner PWA", () => {
  it("blocks users without DELIVERY_PARTNER role via RoleGuard", () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "u-cust-1",
      email: "customer@analoghub.vn",
      fullName: "Khách Hàng",
      roles: ["CUSTOMER"],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/delivery"]}>
          <Routes>
            <Route element={<DeliveryLayout />}>
              <Route path="/delivery" element={<DeliveryPartnerPwaPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.queryByText("Đang nhận đơn")).toBeNull();
  });

  it("renders mobile PWA shell, Amber film-care warning, accepts nearby orders and updates trip status + GPS", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f777-1111-7222-8333-aaaaaaaaaaaa",
      email: "driver@analoghub.vn",
      fullName: "Nguyễn Văn Minh",
      roles: ["CUSTOMER", "DELIVERY_PARTNER"],
    });

    const TASK_UUID = "0194f777-2222-7333-8444-bbbbbbbbbbbb";

    vi.spyOn(deliveryApi, "getAvailableTasks").mockResolvedValue({
      items: [
        {
          taskId: TASK_UUID,
          orderCodeLabel: "LAB-20261205-099",
          referenceType: "LAB_ORDER",
          referenceId: "0194f777-3333-7444-8555-cccccccccccc",
          direction: "CUSTOMER_TO_LAB",
          provider: "INTERNAL_DRIVER",
          status: "PENDING_ASSIGNMENT",
          shippingFeeVnd: 30000,
          distanceToPickupKm: 1.4,
          estimatedRouteDistanceKm: 3.0,
          itemSummaryVi: "Lấy 2 cuộn phim 120mm",
          pickupContactAddress: {
            contactName: "Lê Hoàng",
            fullAddress: "Quận 1",
            latitude: 10.77,
            longitude: 106.7,
          },
          dropoffContactAddress: {
            contactName: "Saigon Analog Lab",
            fullAddress: "Quận 1",
            latitude: 10.78,
            longitude: 106.71,
          },
          isPreviewFallback: false,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });

    const acceptSpy = vi.spyOn(deliveryApi, "acceptTask").mockResolvedValue({
      taskId: TASK_UUID,
      externalTrackingId: "LAB-20261205-099",
      referenceType: "LAB_ORDER",
      referenceId: "0194f777-3333-7444-8555-cccccccccccc",
      direction: "CUSTOMER_TO_LAB",
      provider: "INTERNAL_DRIVER",
      status: "DRIVER_ASSIGNED",
      shippingFeeVnd: 30000,
      pickupContactAddress: { contactName: "Lê Hoàng", fullAddress: "Quận 1" },
      dropoffContactAddress: { contactName: "Saigon Analog Lab", fullAddress: "Quận 1" },
    });

    const gpsSpy = vi.spyOn(deliveryApi, "reportLocation").mockResolvedValue({
      taskId: TASK_UUID,
      status: "OK",
      latitude: 10.77,
      longitude: 106.7,
      persistedToDb: true,
      broadcastedAt: "2026-12-09T10:00:00Z",
    });

    const statusSpy = vi.spyOn(deliveryApi, "updateTaskStatus").mockResolvedValue({
      taskId: TASK_UUID,
      status: "PICKED_UP",
      currentStatus: "PICKED_UP",
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/delivery"]}>
          <Routes>
            <Route element={<DeliveryLayout />}>
              <Route path="/delivery" element={<DeliveryPartnerPwaPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText("Đang nhận đơn")).toBeTruthy();
    expect(
      screen.getByText(/Hàng nhạy sáng & nhiệt — Tránh nắng trực tiếp/i)
    ).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Nhận đơn$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Nhận đơn$/i }));

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(
        TASK_UUID,
        expect.objectContaining({ currentLatitude: 10.7769 }),
        false
      );
      expect(screen.getByText("LAB-20261205-099")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Xác nhận đã lấy cuộn phim/i })
    );

    await waitFor(() => {
      expect(gpsSpy).toHaveBeenCalledTimes(1);
      expect(statusSpy).toHaveBeenCalledWith(
        TASK_UUID,
        expect.objectContaining({ targetStatus: "PICKED_UP" }),
        false
      );
    });
  });
});
