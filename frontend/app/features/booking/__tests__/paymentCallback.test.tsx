import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bookingApi } from "@/features/booking/api/bookingApi";
import PaymentCallbackPage from "@/routes/customer/payment-callback";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useLabOrderHistoryStore } from "@/shared/stores/useLabOrderHistoryStore";

function renderCallback(query: string) {
  return render(
    <MemoryRouter initialEntries={[`/orders/payment-callback${query}`]}>
      <PaymentCallbackPage />
    </MemoryRouter>
  );
}

describe("VNPay Payment Callback Page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useLabOrderHistoryStore.setState({ orders: [] });
    vi.restoreAllMocks();
  });

  it("confirms VNPay IPN, fetches transaction status when authenticated, updates order history, and hides raw UUIDs", async () => {
    const orderUuid = "0192e8b4-7c10-7a21-9b34-1234567890ab";
    const txnUuid = "0192e8b9-3f44-7d91-a211-9876543210fe";
    const escrowUuid = "0192e8bc-9900-7e12-8a44-556677889900";

    useAuthStore.getState().setAuth("jwt-customer-01", {
      id: "0192e800-5566-7111-9222-112233445566",
      email: "khach@analoghub.vn",
      fullName: "Minh Anh",
      roles: ["CUSTOMER"],
    });

    useLabOrderHistoryStore.getState().recordOrder({
      orderId: orderUuid,
      orderCode: "LAB-20261128-0452",
      labId: "lab-01",
      labName: "Saigon Grain Darkroom",
      totalRolls: 2,
      totalAmountVnd: 315000,
      status: "PENDING_PAYMENT",
      createdAt: "2026-11-28T10:00:00Z",
    });

    const ipnSpy = vi.spyOn(bookingApi, "confirmVnpayIpn").mockResolvedValue({
      RspCode: "00",
      Message: "Confirm Success",
    });

    const statusSpy = vi.spyOn(bookingApi, "getTransactionStatus").mockResolvedValue({
      transactionId: txnUuid,
      txnCode: "PAY202611281700001234",
      payerUserId: "0192e800-5566-7111-9222-112233445566",
      paymentPurpose: "LAB_ORDER",
      referenceId: orderUuid,
      gatewayProvider: "VNPAY",
      gatewayTxnNo: "14398512",
      amountVnd: 315000,
      status: "SUCCEEDED",
      escrowHold: {
        escrowId: escrowUuid,
        status: "HELD",
        grossAmountVnd: 315000,
        refundedAmountVnd: 0,
      },
      paidAt: "2026-11-28T10:05:00Z",
    });

    const { container } = renderCallback(
      "?vnp_Amount=31500000&vnp_BankCode=NCB&vnp_PayDate=20261128170500&vnp_ResponseCode=00&vnp_TransactionNo=14398512&vnp_TransactionStatus=00&vnp_TxnRef=PAY202611281700001234&vnp_SecureHash=abc123&ignored=1"
    );

    await waitFor(() => {
      expect(screen.getByText(/Giao dịch VNPay đã được xác nhận/i)).toBeTruthy();
    });

    expect(ipnSpy).toHaveBeenCalledWith({
      vnp_Amount: "31500000",
      vnp_BankCode: "NCB",
      vnp_PayDate: "20261128170500",
      vnp_ResponseCode: "00",
      vnp_TransactionNo: "14398512",
      vnp_TransactionStatus: "00",
      vnp_TxnRef: "PAY202611281700001234",
      vnp_SecureHash: "abc123",
    });
    expect(statusSpy).toHaveBeenCalledWith("PAY202611281700001234");
    expect(screen.getByText("315.000 ₫")).toBeTruthy();
    expect(screen.getByText("PAY202611281700001234")).toBeTruthy();
    expect(screen.getByText(/Đang tạm giữ an toàn \(Escrow\)/i)).toBeTruthy();

    const updatedOrder = useLabOrderHistoryStore
      .getState()
      .orders.find((o) => o.orderId === orderUuid);
    expect(updatedOrder?.status).toBe("PAID_WAITING_FILM");

    const text = container.textContent || "";
    expect(text).not.toContain(orderUuid);
    expect(text).not.toContain(txnUuid);
    expect(text).not.toContain(escrowUuid);
  });

  it("renders friendly cancellation message when vnp_ResponseCode is 24", async () => {
    vi.spyOn(bookingApi, "confirmVnpayIpn").mockResolvedValue({
      RspCode: "00",
      Message: "Confirm Success",
    });

    renderCallback(
      "?vnp_Amount=31500000&vnp_ResponseCode=24&vnp_TransactionStatus=02&vnp_TxnRef=PAY202611281700001235&vnp_SecureHash=abc123"
    );

    await waitFor(() => {
      expect(screen.getByText(/Giao dịch không thành công/i)).toBeTruthy();
    });
    expect(screen.getByText(/Bạn đã hủy giao dịch thanh toán trên cổng VNPay/i)).toBeTruthy();
  });

  it("renders checksum verification error when IPN returns RspCode 97", async () => {
    vi.spyOn(bookingApi, "confirmVnpayIpn").mockResolvedValue({
      RspCode: "97",
      Message: "Invalid Checksum",
    });

    renderCallback(
      "?vnp_Amount=31500000&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TxnRef=PAY202611281700001236&vnp_SecureHash=forged"
    );

    await waitFor(() => {
      expect(screen.getByText(/Không thể xác nhận giao dịch thanh toán/i)).toBeTruthy();
    });
    expect(screen.getByText(/Chữ ký xác thực giao dịch \(checksum\) không hợp lệ/i)).toBeTruthy();
    expect(screen.queryByText(/Giao dịch VNPay đã được xác nhận/i)).toBeNull();
  });

  it("skips getTransactionStatus when unauthenticated while confirming IPN and showing summary", async () => {
    const ipnSpy = vi.spyOn(bookingApi, "confirmVnpayIpn").mockResolvedValue({
      RspCode: "00",
      Message: "Confirm Success",
    });
    const statusSpy = vi.spyOn(bookingApi, "getTransactionStatus");

    renderCallback(
      "?vnp_Amount=20000000&vnp_BankCode=NCB&vnp_PayDate=20261128171000&vnp_ResponseCode=00&vnp_TransactionNo=14398999&vnp_TransactionStatus=00&vnp_TxnRef=PAY202611281700001237&vnp_SecureHash=abc999"
    );

    await waitFor(() => {
      expect(screen.getByText(/Giao dịch VNPay đã được xác nhận/i)).toBeTruthy();
    });

    expect(ipnSpy).toHaveBeenCalledTimes(1);
    expect(statusSpy).not.toHaveBeenCalled();
    expect(screen.getByText("200.000 ₫")).toBeTruthy();
  });

  it("completes verification and exits loading spinner under React.StrictMode remounts", async () => {
    const ipnSpy = vi.spyOn(bookingApi, "confirmVnpayIpn").mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ RspCode: "00", Message: "Confirm Success" }), 10)
        )
    );

    render(
      <React.StrictMode>
        <MemoryRouter
          initialEntries={[
            "/orders/payment-callback?vnp_Amount=7000000&vnp_BankCode=NCB&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TxnRef=PAY202612122349147726&vnp_SecureHash=sig7726",
          ]}
        >
          <PaymentCallbackPage />
        </MemoryRouter>
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByText(/Giao dịch VNPay đã được xác nhận/i)).toBeTruthy();
    });

    expect(ipnSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText("70.000 ₫")).toBeTruthy();
  });
});
