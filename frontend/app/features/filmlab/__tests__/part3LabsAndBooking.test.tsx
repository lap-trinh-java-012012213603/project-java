import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bookingApi } from "@/features/booking/api/bookingApi";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { LabCard } from "@/features/filmlab/components/LabCard";
import type { LabSearchHitDto } from "@/features/filmlab/types";
import { iamApi } from "@/features/iam/api/iamApi";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import BookingWizardPage from "@/routes/customer/booking-wizard";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useBookingDraftStore } from "@/shared/stores/useBookingDraftStore";

function renderWithProviders(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Part 3 Film Lab Discovery & 3-Step Booking Wizard", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useBookingDraftStore.getState().resetDraft();
    vi.restoreAllMocks();
  });

  it("renders LabCard with consumer Vietnamese labels and hides internal labId or raw codes", () => {
    const labHit: LabSearchHitDto = {
      labId: "0192e8f0-1111-7c11-8a22-3f4e5a6b7c8e",
      slug: "saigon-grain-darkroom",
      name: "Saigon Grain Darkroom",
      bio: "Tráng scan màu ấm tự nhiên",
      fullAddress: "42/8 Trần Cao Vân, Quận 3",
      districtCode: "770",
      provinceCode: "79",
      supportedFormats: ["FMT_135"],
      supportedProcesses: ["ECN2"],
      scannerModels: ["NORITSU_HS1800"],
      minPriceVnd: 65000,
      estimatedTurnaroundHours: 18,
      isAcceptingOrders: true,
      avgRating: 4.9,
      reviewCount: 42,
    };

    const { container } = renderWithProviders(<LabCard lab={labHit} />);

    expect(screen.getByText("Saigon Grain Darkroom")).toBeTruthy();
    expect(screen.getByText("Phim 35mm")).toBeTruthy();
    expect(screen.getByText("Điện ảnh ECN-2")).toBeTruthy();
    expect(screen.getByText("Noritsu HS-1800")).toBeTruthy();
    expect(screen.getByText("Quận 3, TP. Hồ Chí Minh")).toBeTruthy();

    const fullText = container.textContent || "";
    expect(fullText).not.toContain("0192e8f0");
    expect(fullText).not.toContain("FMT_135");
    expect(fullText).not.toContain("ECN2");
    expect(fullText).not.toContain("NORITSU_HS1800");
  });

  it("walks through 3-step BookingWizard, computes pickup fee accurately, and calls createOrder + createCheckout", async () => {
    useAuthStore.getState().setAuth("jwt-user-01", {
      id: "user-01",
      email: "khach@analoghub.vn",
      fullName: "Minh Anh",
      roles: ["CUSTOMER"],
    });

    useBookingDraftStore.getState().setLabContext({
      labId: "lab-01",
      labSlug: "saigon-grain-darkroom",
      labName: "Saigon Grain Darkroom",
      labAddress: "42/8 Trần Cao Vân, Quận 3",
      labOwnerUserId: "owner-01",
    });
    useBookingDraftStore.getState().addOrUpdateItem({
      servicePackageId: "pkg-01",
      packageName: "Tráng & Scan 35mm tiêu chuẩn",
      filmFormat: "FMT_135",
      processType: "C41",
      scanResolution: "STD_JPEG",
      unitPriceVnd: 85000,
      rollQuantity: 2,
      pushPullStops: 0,
    });

    vi.spyOn(filmlabApi, "getLabDetail").mockResolvedValue({
      lab: {
        id: "lab-01",
        ownerUserId: "owner-01",
        slug: "saigon-grain-darkroom",
        name: "Saigon Grain Darkroom",
        fullAddress: "42/8 Trần Cao Vân, Quận 3",
        status: "ACTIVE",
      },
      packages: [
        {
          id: "pkg-01",
          labId: "lab-01",
          categoryCode: "DEV_AND_SCAN",
          name: "Tráng & Scan 35mm tiêu chuẩn",
          filmFormat: "FMT_135",
          processType: "C41",
          scanResolution: "STD_JPEG",
          unitPriceVnd: 85000,
          estimatedHours: 18,
          isActive: true,
        },
      ],
    });
    vi.spyOn(filmlabApi, "getFilmStocks").mockResolvedValue([]);
    vi.spyOn(iamApi, "getMyAddresses").mockResolvedValue([
      {
        id: "addr-1",
        recipientName: "Minh Anh",
        recipientPhone: "0901234567",
        fullAddress: "142 Nguyễn Thị Minh Khai",
        provinceCode: "79",
        districtCode: "760",
        wardCode: "26734",
        isDefault: true,
      },
    ]);
    vi.spyOn(ordersWalletApi, "getMyWallet").mockResolvedValue({
      walletId: "w-01",
      availableBalanceVnd: 500000,
      lockedBalanceVnd: 0,
      totalBalanceVnd: 500000,
      pendingEscrowReceivableVnd: 0,
      currency: "VND",
    });

    const createOrderSpy = vi.spyOn(bookingApi, "createOrder").mockResolvedValue({
      id: "ord-uuid-999",
      orderCode: "ORD-2026-8899",
      customerId: "user-01",
      labId: "lab-01",
      status: "PENDING_PAYMENT",
      fulfillmentIn: "PICKUP_DELIVERY",
      fulfillmentOut: "DIGITAL_ONLY",
      negativeHandlingPolicy: "HOLD_30_DAYS",
      totalRolls: 2,
      subtotalVnd: 170000,
      deliveryFeeVnd: 30000,
      discountVnd: 0,
      totalAmountVnd: 200000,
      items: [],
    });

    const createCheckoutSpy = vi.spyOn(bookingApi, "createCheckout").mockResolvedValue({
      transactionId: "txn-01",
      txnCode: "TXN-01",
      paymentPurpose: "LAB_ORDER",
      referenceId: "ord-uuid-999",
      gatewayProvider: "VNPAY",
      amountVnd: 200000,
      status: "PENDING",
      checkoutUrl: "https://sandbox.vnpayment.vn/pay/mock",
    });

    const { container } = renderWithProviders(<BookingWizardPage />);

    // Bước 1 -> Bước 2
    expect(screen.getAllByText("170.000 ₫").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Tiếp theo: Chọn cách giao nhận/i }));

    // Bước 2: chọn Tài xế đến lấy tận nơi (+30.000 ₫) và chờ sổ địa chỉ nạp xong
    fireEvent.click(screen.getByText("Tài xế đến lấy tận nơi"));
    await waitFor(() => {
      expect(screen.getAllByText("200.000 ₫").length).toBeGreaterThanOrEqual(1);
      expect(
        (screen.getByRole("button", { name: /Tiếp theo: Xác nhận & Thanh toán/i }) as HTMLButtonElement)
          .disabled
      ).toBe(false);
    });
    fireEvent.click(screen.getByRole("button", { name: /Tiếp theo: Xác nhận & Thanh toán/i }));

    // Bước 3: xác nhận đặt lịch
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận đặt lịch & Thanh toán/i }));

    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledTimes(1);
      expect(createCheckoutSpy).toHaveBeenCalledTimes(1);
    });

    expect(createOrderSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        labId: "lab-01",
        fulfillmentIn: "PICKUP_DELIVERY",
        fulfillmentOut: "DIGITAL_ONLY",
      })
    );
    expect(createCheckoutSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentPurpose: "LAB_ORDER",
        referenceCode: "ORD-2026-8899",
        payeeUserId: "owner-01",
        amountVnd: 200000,
      })
    );

    await waitFor(() => {
      expect(screen.getByText(/Đơn hàng ORD-2026-8899 đã được khởi tạo/i)).toBeTruthy();
    });
    expect(container.textContent).not.toContain("ord-uuid-999");
  });
});
