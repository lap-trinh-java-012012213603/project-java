import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bookingApi } from "@/features/booking/api/bookingApi";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import LabOrderDetailPage from "@/routes/customer/order-detail";
import OrdersAndWalletPage from "@/routes/customer/orders-wallet";
import { useAuthStore } from "@/shared/stores/useAuthStore";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

describe("UI-05 Orders, Wallet & Lab Order Detail", () => {
  it("renders ErrorRetryState instead of fake demo wallet balance when getMyWallet fails for an authenticated user", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f111-1111-7222-8333-aaaaaaaaaaaa",
      email: "khai@analoghub.vn",
      fullName: "Tô Nguyễn Khải",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(bookingApi, "getMyOrders").mockResolvedValue([]);
    vi.spyOn(filmlabApi, "searchLabs").mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
    vi.spyOn(ordersWalletApi, "getMyWallet").mockRejectedValue(new Error("Network down"));
    vi.spyOn(ordersWalletApi, "getMyWalletLedger").mockResolvedValue({
      items: [],
      page: 0,
      size: 15,
      totalElements: 0,
      totalPages: 0,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/orders-wallet"]}>
          <OrdersAndWalletPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Không thể tải số dư Ví AnalogHub/i)).toBeTruthy();
    });

    // Must never display fake DEMO_WALLET_SUMMARY balance (1.250.000 ₫)
    expect(container.textContent || "").not.toContain("1.250.000");
  });

  it("renders /orders/:orderId with QR code, 6-step darkroom timeline, roll items and zero UUID/enum leaks", async () => {
    const ORDER_UUID = "0194f333-1111-7222-8333-aaaaaaaaaaaa";
    const LAB_UUID = "0194f333-2222-7333-9444-bbbbbbbbbbbb";

    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f333-3333-7444-a555-cccccccccccc",
      email: "khai@analoghub.vn",
      fullName: "Tô Nguyễn Khải",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(bookingApi, "getOrder").mockResolvedValue({
      id: ORDER_UUID,
      orderCode: "LAB-20261205-018",
      customerId: "0194f333-3333-7444-a555-cccccccccccc",
      labId: LAB_UUID,
      status: "IN_LAB_PROCESSING",
      fulfillmentIn: "PICKUP_DELIVERY",
      fulfillmentOut: "RETURN_DELIVERY_NEGATIVE",
      negativeHandlingPolicy: "KEEP_AT_LAB_30_DAYS",
      totalRolls: 2,
      subtotalVnd: 210000,
      deliveryFeeVnd: 30000,
      discountVnd: 0,
      totalAmountVnd: 240000,
      createdAt: "2026-12-05T10:15:00Z",
      items: [
        {
          id: "0194f333-4444-7555-b666-dddddddddddd",
          servicePackageId: "0194f333-5555-7666-c777-eeeeeeeeeeee",
          packageNameSnapshot: "Gói Tráng & Scan Tiêu Chuẩn",
          filmFormat: "FMT_135",
          processType: "C41",
          scanResolution: "TIFF_16BIT",
          rollQuantity: 2,
          unitPriceSnapshotVnd: 105000,
          pushPullStops: 1,
          specialInstructions: "[IN ẢNH: 10×15 cm Matte]",
        },
      ],
    });

    vi.spyOn(filmlabApi, "getLabDetail").mockResolvedValue({
      lab: {
        id: LAB_UUID,
        slug: "saigon-analog-lab",
        name: "Saigon Analog Lab",
        fullAddress: "18Bis Nguyễn Thị Minh Khai, Quận 1",
        provinceCode: "79",
        districtCode: "760",
        isAcceptingOrders: true,
        supportedProcesses: ["C41"],
      },
      packages: [],
    } as never);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[`/orders/${ORDER_UUID}`]}>
          <Routes>
            <Route path="/orders/:orderId" element={<LabOrderDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Mã đơn LAB-20261205-018/i)).toBeTruthy();
      expect(screen.getByText("Saigon Analog Lab")).toBeTruthy();
    });

    const text = container.textContent || "";
    expect(text).toContain("Saigon Analog Lab");
    expect(text).toContain("Tiến độ buồng tối theo thời gian thực");
    expect(text).toContain("Dịch vụ in ảnh: 10×15 cm Matte");
    expect(text).toContain("Bảo chứng hoàn 100% phí scan nếu phim trắng");
    expect(container.querySelector("svg")).toBeTruthy();

    // Consumer privacy checks
    expect(text).not.toContain(ORDER_UUID);
    expect(text).not.toContain(LAB_UUID);
    expect(text).not.toContain("FMT_135");
    expect(text).not.toContain("TIFF_16BIT");
  });
});
