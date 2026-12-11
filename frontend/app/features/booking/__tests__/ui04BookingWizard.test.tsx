import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bookingApi } from "@/features/booking/api/bookingApi";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { iamApi } from "@/features/iam/api/iamApi";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import BookingWizardPage, { getAllowedNegativePolicies } from "@/routes/customer/booking-wizard";
import PaymentCallbackPage from "@/routes/customer/payment-callback";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useBookingDraftStore } from "@/shared/stores/useBookingDraftStore";

function renderWithProviders(ui: React.ReactNode, initialEntries: string[] = ["/bookings/new"]) {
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

describe("UI-04 Booking Wizard 3-Step Validation, Printing Add-on, Wallet Balance & Callback CTA", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useBookingDraftStore.getState().resetDraft();
    vi.restoreAllMocks();
  });

  it("prevents contradictory fulfillmentOut and negativeHandlingPolicy combinations", () => {
    const returnDeliveryOptions = getAllowedNegativePolicies("RETURN_DELIVERY_NEGATIVE");
    expect(returnDeliveryOptions.some((o) => o.value === "DISPOSE_AFTER_SCAN")).toBe(false);

    const selfPickupOptions = getAllowedNegativePolicies("SELF_PICKUP_NEGATIVE");
    expect(selfPickupOptions.some((o) => o.value === "DISPOSE_AFTER_SCAN")).toBe(false);

    const digitalOnlyOptions = getAllowedNegativePolicies("DIGITAL_ONLY");
    expect(digitalOnlyOptions.some((o) => o.value === "RETURN_IMMEDIATELY")).toBe(false);
  });

  it("locks Step 3 when delivery is chosen without an address, supports printing add-on, and displays real wallet balance", async () => {
    useAuthStore.getState().setAuth("jwt-user-01", {
      id: "user-01",
      email: "khach@analoghub.vn",
      fullName: "Nguyễn Quốc Huy",
      roles: ["CUSTOMER"],
    });

    useBookingDraftStore.getState().setLabContext({
      labId: "lab-01",
      labSlug: "saigon-analog-lab",
      labName: "Saigon Analog Lab",
      labAddress: "42 Trần Cao Vân, Quận 3",
      labOwnerUserId: "owner-real-01",
    });
    useBookingDraftStore.getState().addOrUpdateItem({
      servicePackageId: "pkg-01",
      packageName: "Tráng & Scan 35mm C-41",
      filmFormat: "FMT_135",
      processType: "C41",
      scanResolution: "STD_JPEG",
      unitPriceVnd: 80000,
      rollQuantity: 1,
      pushPullStops: 0,
    });

    vi.spyOn(filmlabApi, "getLabDetail").mockResolvedValue({
      lab: {
        id: "lab-01",
        ownerUserId: "owner-real-01",
        slug: "saigon-analog-lab",
        name: "Saigon Analog Lab",
        fullAddress: "42 Trần Cao Vân, Quận 3",
        status: "ACTIVE",
      },
      packages: [
        {
          id: "pkg-01",
          labId: "lab-01",
          categoryCode: "DEV_AND_SCAN",
          name: "Tráng & Scan 35mm C-41",
          filmFormat: "FMT_135",
          processType: "C41",
          scanResolution: "STD_JPEG",
          unitPriceVnd: 80000,
          estimatedHours: 16,
          isActive: true,
        },
      ],
    });
    vi.spyOn(filmlabApi, "getFilmStocks").mockResolvedValue([]);
    vi.spyOn(iamApi, "getMyAddresses").mockResolvedValue([]);
    vi.spyOn(ordersWalletApi, "getMyWallet").mockResolvedValue({
      walletId: "w-01",
      availableBalanceVnd: 250000,
      lockedBalanceVnd: 0,
      totalBalanceVnd: 250000,
      pendingEscrowReceivableVnd: 0,
      currency: "VND",
    });

    renderWithProviders(<BookingWizardPage />);

    // Step 1: toggle Printing add-on (+45.000 ₫ for 10x15)
    const printCheckbox = screen.getByRole("checkbox", {
      name: /Bật dịch vụ in ảnh cho nhóm cuộn #1/i,
    });
    fireEvent.click(printCheckbox);

    await waitFor(() => {
      expect(screen.getAllByText("125.000 ₫").length).toBeGreaterThanOrEqual(1);
    });

    // Advance to Step 2
    fireEvent.click(screen.getByRole("button", { name: /Tiếp theo: Chọn cách giao nhận/i }));

    // Choose delivery pickup while address book is empty -> Step 3 must be locked/disabled
    fireEvent.click(screen.getByText("Tài xế đến lấy tận nơi"));

    const step3Pill = screen.getByRole("button", { name: /3\. Thanh toán/i }) as HTMLButtonElement;
    const nextStep3Btn = screen.getByRole("button", {
      name: /Tiếp theo: Xác nhận & Thanh toán/i,
    }) as HTMLButtonElement;
    expect(step3Pill.disabled).toBe(true);
    expect(nextStep3Btn.disabled).toBe(true);

    // Switch back to self drop-off -> Step 3 unlocks and displays real wallet balance
    fireEvent.click(screen.getByText("Tự mang phim tới tiệm"));
    expect(nextStep3Btn.disabled).toBe(false);
    fireEvent.click(nextStep3Btn);

    await waitFor(() => {
      expect(screen.getByText("250.000 ₫")).toBeTruthy();
      expect(screen.getByText("Đủ thanh toán")).toBeTruthy();
    });
  });

  it("shows primary CTA linking directly to Lab Order Detail on successful VNPay callback", async () => {
    const orderId = "0192e8b4-7c10-7a21-9b34-1234567890ab";
    useAuthStore.getState().setAuth("jwt-user-01", {
      id: "user-01",
      email: "khach@analoghub.vn",
      fullName: "Nguyễn Quốc Huy",
      roles: ["CUSTOMER"],
    });
    vi.spyOn(bookingApi, "confirmVnpayIpn").mockResolvedValue({
      RspCode: "00",
      Message: "Confirm Success",
    });
    vi.spyOn(bookingApi, "getTransactionStatus").mockResolvedValue({
      transactionId: "txn-01",
      txnCode: "PAY-01",
      payerUserId: "user-01",
      paymentPurpose: "LAB_ORDER",
      referenceId: orderId,
      gatewayProvider: "VNPAY",
      amountVnd: 125000,
      status: "SUCCEEDED",
    });

    renderWithProviders(
      <PaymentCallbackPage />,
      [
        "/orders/payment-callback?vnp_Amount=12500000&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TxnRef=PAY-01&vnp_SecureHash=ok",
      ]
    );

    await waitFor(() => {
      const ctaLink = screen.getByRole("link", { name: "Xem chi tiết đơn hàng của tôi" });
      expect(ctaLink.getAttribute("href")).toBe(`/orders/${orderId}`);
    });
  });
});
