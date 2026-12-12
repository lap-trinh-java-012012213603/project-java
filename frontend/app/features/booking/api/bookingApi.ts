import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import type {
  CheckoutResponse,
  CreateCheckoutRequest,
  CreateLabOrderRequest,
  LabOrderResponse,
  TransactionStatusResponse,
  VnpayIpnResponse,
} from "../types";

export const LAB_DELIVERY_FEE_VND = 30000;

export function calculateLabDeliveryFee(
  fulfillmentIn: "SELF_DROP_OFF" | "PICKUP_DELIVERY",
  fulfillmentOut: "DIGITAL_ONLY" | "SELF_PICKUP_NEGATIVE" | "RETURN_DELIVERY_NEGATIVE"
): number {
  return fulfillmentIn === "PICKUP_DELIVERY" || fulfillmentOut === "RETURN_DELIVERY_NEGATIVE"
    ? LAB_DELIVERY_FEE_VND
    : 0;
}

export function redirectToCheckoutUrl(checkoutUrl: string): void {
  if (typeof window === "undefined" || !checkoutUrl) return;
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return;
  window.location.assign(checkoutUrl);
}

export const bookingApi = {
  async createOrder(payload: CreateLabOrderRequest): Promise<LabOrderResponse> {
    const { data } = await httpClient.post<ApiResponse<LabOrderResponse>>(
      "/api/v1/bookings/orders",
      payload
    );
    return unwrapApiData(data);
  },

  async getOrder(orderId: string): Promise<LabOrderResponse> {
    const { data } = await httpClient.get<ApiResponse<LabOrderResponse>>(
      `/api/v1/bookings/orders/${orderId}`
    );
    return unwrapApiData(data);
  },

  async getMyOrders(): Promise<LabOrderResponse[]> {
    const { data } = await httpClient.get<ApiResponse<LabOrderResponse[]>>(
      "/api/v1/bookings/orders/me"
    );
    return unwrapApiData(data);
  },

  async cancelOrder(orderId: string, reason: string): Promise<LabOrderResponse> {
    const { data } = await httpClient.post<ApiResponse<LabOrderResponse>>(
      `/api/v1/bookings/orders/${orderId}/cancel`,
      { reason }
    );
    return unwrapApiData(data);
  },

  async createCheckout(payload: CreateCheckoutRequest): Promise<CheckoutResponse> {
    const defaultReturnUrl =
      typeof window !== "undefined" && /^https?:\/\//i.test(window.location.origin)
        ? `${window.location.origin}/orders/payment-callback`
        : undefined;
    const requestBody: CreateCheckoutRequest = {
      ...payload,
      ...(payload.returnUrlOverride || !defaultReturnUrl
        ? {}
        : { returnUrlOverride: defaultReturnUrl }),
    };
    const { data } = await httpClient.post<ApiResponse<CheckoutResponse>>(
      "/api/v1/payments/checkout-url",
      requestBody
    );
    return unwrapApiData(data);
  },

  async confirmVnpayIpn(vnpParams: Record<string, string>): Promise<VnpayIpnResponse> {
    const { data } = await httpClient.get<VnpayIpnResponse>(
      "/api/v1/webhooks/payment/vnpay-ipn",
      { params: vnpParams }
    );
    return data;
  },

  async getTransactionStatus(txnCode: string): Promise<TransactionStatusResponse> {
    const { data } = await httpClient.get<ApiResponse<TransactionStatusResponse>>(
      `/api/v1/payments/transactions/${encodeURIComponent(txnCode)}`
    );
    return unwrapApiData(data);
  },
};
