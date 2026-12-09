import React, { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, ShieldCheck, Truck, Wallet } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { bookingApi } from "@/features/booking/api/bookingApi";
import type { CreateCheckoutRequest } from "@/features/booking/types";
import { InlineAddressPicker } from "@/features/iam/components/InlineAddressPicker";
import type { UserAddressDto } from "@/features/iam/types";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";
import { marketplaceApi } from "../api/marketplaceApi";
import { formatDeliveryProviderLabel } from "../data/curatedMarketplaceFallback";
import type {
  DeliveryProviderCode,
  ListingDetail,
  MarketOrderCreatedResult,
} from "../types";

export interface BuyNowEscrowModalProps {
  isOpen: boolean;
  onClose: () => void;
  listing: ListingDetail;
}

const DELIVERY_OPTIONS: Array<{ value: DeliveryProviderCode; label: string }> = [
  { value: "LALAMOVE", label: formatDeliveryProviderLabel("LALAMOVE") },
  { value: "AHAMOVE", label: formatDeliveryProviderLabel("AHAMOVE") },
  { value: "INTERNAL_DRIVER", label: formatDeliveryProviderLabel("INTERNAL_DRIVER") },
];

export const BuyNowEscrowModal: React.FC<BuyNowEscrowModalProps> = ({
  isOpen,
  onClose,
  listing,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const acceptedOffer =
    listing.viewerActiveOffer?.status?.toUpperCase() === "ACCEPTED"
      ? listing.viewerActiveOffer
      : null;

  const effectiveItemPrice =
    acceptedOffer?.offeredPriceVnd && acceptedOffer.offeredPriceVnd > 0
      ? acceptedOffer.offeredPriceVnd
      : listing.priceVnd;

  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [selectedAddressProvince, setSelectedAddressProvince] = useState<string>(
    listing.provinceCode || "79"
  );
  const [deliveryProvider, setDeliveryProvider] =
    useState<DeliveryProviderCode>("LALAMOVE");
  const [gatewayProvider, setGatewayProvider] = useState<"VNPAY" | "INTERNAL_WALLET">(
    "VNPAY"
  );
  const [buyerNote, setBuyerNote] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<MarketOrderCreatedResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setCreatedOrder(null);
  }, [isOpen]);

  const handleSelectAddress = useCallback(
    (addressId: string, address?: UserAddressDto) => {
      setSelectedAddressId(addressId);
      if (address?.provinceCode) {
        setSelectedAddressProvince(address.provinceCode);
      }
    },
    []
  );

  const shippingEstimateQuery = useQuery({
    queryKey: [
      ...queryKeys.marketplace.all,
      "shipping-estimate",
      listing.provinceCode,
      selectedAddressProvince,
      deliveryProvider,
    ],
    queryFn: () =>
      marketplaceApi.estimateShippingFee({
        sellerProvinceCode: listing.provinceCode,
        buyerProvinceCode: selectedAddressProvince,
        provider: deliveryProvider,
      }),
    enabled: isOpen,
  });

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.summary(),
    queryFn: ordersWalletApi.getMyWallet,
    enabled: isOpen && isAuthenticated && !listing.isDemo,
  });

  const estimatedShippingFeeVnd = shippingEstimateQuery.data?.estimatedFeeVnd ?? 35000;
  const estimatedTotalPayableVnd = effectiveItemPrice + estimatedShippingFeeVnd;
  const walletBalanceVnd = walletQuery.data?.availableBalanceVnd ?? 0;
  const isWalletSufficient = walletBalanceVnd >= estimatedTotalPayableVnd;

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const order = await marketplaceApi.createMarketOrder({
        listingId: listing.id,
        acceptedOfferId: acceptedOffer?.offerId,
        shippingAddressId: selectedAddressId,
        deliveryProvider,
        buyerNote: buyerNote.trim() || undefined,
      });

      const checkoutPayload: CreateCheckoutRequest = {
        paymentPurpose:
          (order.paymentPurpose as CreateCheckoutRequest["paymentPurpose"]) ||
          "MARKETPLACE_ORDER",
        referenceId: order.id,
        referenceCode: order.orderCode,
        payeeUserId: order.sellerUserId,
        amountVnd: order.totalPayableVnd,
        gatewayProvider,
        locale: "vn",
      };

      const checkout = await bookingApi.createCheckout(checkoutPayload);
      return { order, checkout };
    },
    onSuccess: ({ order, checkout }) => {
      setCreatedOrder(order);
      if (checkout.checkoutUrl && typeof window !== "undefined") {
        notifySuccess("Đang chuyển sang cổng thanh toán an toàn...");
        window.location.assign(checkout.checkoutUrl);
        return;
      }
      notifySuccess("Thanh toán giữ tiền bảo vệ 72h thành công");
    },
    onError: (err) => {
      setErrorMsg(parseApiError(err));
    },
  });

  const handleConfirmPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (listing.isDemo) {
      notifyInfo(
        "Đây là thiết bị mẫu minh họa",
        "Hãy chọn các tin đang rao bán thực tế trên Chợ để trải nghiệm đặt mua & bảo vệ 72h."
      );
      return;
    }

    if (!isAuthenticated) {
      onClose();
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }

    if (!selectedAddressId) {
      setErrorMsg("Vui lòng chọn hoặc thêm địa chỉ nhận máy.");
      return;
    }

    if (gatewayProvider === "INTERNAL_WALLET" && walletQuery.data && !isWalletSufficient) {
      setErrorMsg(
        "Số dư Ví AnalogHub chưa đủ để thanh toán đơn này. Hãy chuyển sang cổng VNPay hoặc nạp thêm ví."
      );
      return;
    }

    checkoutMutation.mutate();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Mua ngay với Bảo vệ 72 giờ"
      description={listing.title}
      maxWidth="lg"
    >
      {createdOrder ? (
        <div className="space-y-4 py-2">
          <div className="rounded-xl bg-sage-bg border border-sage-text/25 p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-sage-text shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-ink">
                Đơn hàng {createdOrder.orderCode} đã được tạo thành công
              </p>
              <p className="text-ink-secondary">
                Tổng thanh toán: {formatVnd(createdOrder.totalPayableVnd)} (bao gồm phí vận chuyển{" "}
                {formatVnd(createdOrder.shippingFeeVnd)}). Tiền được giữ an toàn trong 72 giờ kể từ lúc bạn nhận máy.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Đóng
            </Button>
            <Link to="/orders-wallet">
              <Button variant="primary">Xem đơn hàng của tôi</Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleConfirmPurchase} className="space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-brick-bg border border-brick-text/30 px-4 py-3 text-xs sm:text-sm text-brick-text">
              {errorMsg}
            </div>
          )}

          {/* 72h Escrow Explanation */}
          <div className="rounded-xl bg-sage-bg/70 border border-sage-text/20 p-3.5 flex items-start gap-3 text-xs text-ink-secondary">
            <ShieldCheck className="w-5 h-5 text-sage-text shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-ink">Cơ chế giữ tiền bảo vệ người mua 72h</p>
              <p>
                AnalogHub tạm giữ tiền thanh toán cho đến khi bạn nhận máy và có trọn 72 giờ để lắp phim chụp thử, kiểm tra cơ tốc &amp; đo sáng trước khi xác nhận giải ngân cho người bán.
              </p>
            </div>
          </div>

          {/* Inline Address Picker */}
          {!listing.isDemo && (
            <InlineAddressPicker
              label="Địa chỉ nhận thiết bị"
              selectedAddressId={selectedAddressId}
              onSelectAddress={handleSelectAddress}
              enabled={isOpen && !listing.isDemo}
            />
          )}

          {/* Delivery & Payment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Đơn vị vận chuyển"
              options={DELIVERY_OPTIONS}
              value={deliveryProvider}
              onChange={(e) => setDeliveryProvider(e.target.value as DeliveryProviderCode)}
            />
            <Select
              label="Phương thức thanh toán"
              options={[
                { value: "VNPAY", label: "Cổng VNPay (QR / Thẻ nội địa)" },
                { value: "INTERNAL_WALLET", label: "Ví AnalogHub" },
              ]}
              value={gatewayProvider}
              onChange={(e) =>
                setGatewayProvider(e.target.value as "VNPAY" | "INTERNAL_WALLET")
              }
            />
          </div>

          {/* Transparent Escrow & Shipping Fee Breakdown BEFORE confirming */}
          <div className="rounded-xl bg-surface border border-border p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between text-ink-secondary">
              <span>
                {acceptedOffer ? "Giá thiết bị (theo thỏa thuận)" : "Giá thiết bị"}
              </span>
              <div className="inline-flex items-center gap-2">
                {acceptedOffer && (
                  <Badge variant="sage" size="sm">
                    Giá đã chốt
                  </Badge>
                )}
                <span className="font-medium text-ink">
                  {formatVnd(effectiveItemPrice)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-terracotta-cta" />
                Phí vận chuyển ({formatDeliveryProviderLabel(deliveryProvider)})
              </span>
              <span className="font-medium text-ink">
                {formatVnd(estimatedShippingFeeVnd)}
              </span>
            </div>

            <div className="pt-2.5 border-t border-border flex items-center justify-between">
              <span className="font-semibold text-ink">Tổng thanh toán</span>
              <span className="text-lg font-semibold text-terracotta-cta">
                {formatVnd(estimatedTotalPayableVnd)}
              </span>
            </div>

            {isAuthenticated && !listing.isDemo && (
              <div className="pt-2.5 border-t border-border flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                  <Wallet className="w-3.5 h-3.5 text-terracotta-cta" />
                  Số dư Ví AnalogHub hiện có:{" "}
                  <strong className="text-ink">
                    {walletQuery.isLoading
                      ? "Đang kiểm tra..."
                      : formatVnd(walletBalanceVnd)}
                  </strong>
                </span>
                {walletQuery.data && (
                  <span
                    className={
                      isWalletSufficient
                        ? "font-medium text-sage-text inline-flex items-center gap-1"
                        : "font-medium text-amber-text inline-flex items-center gap-1"
                    }
                  >
                    {isWalletSufficient ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đủ thanh toán
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" />
                        Thiếu {formatVnd(estimatedTotalPayableVnd - walletBalanceVnd)}
                      </>
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          <Textarea
            label="Lời nhắn cho người bán khi đóng gói (tùy chọn)"
            rows={2}
            placeholder="Ví dụ: Nhờ bạn bọc kỹ chống sốc hai lớp và chụp ảnh số seri trước khi giao..."
            value={buyerNote}
            onChange={(e) => setBuyerNote(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" isLoading={checkoutMutation.isPending}>
              {listing.isDemo
                ? "Xem hướng dẫn mua bảo vệ 72h"
                : "Xác nhận đặt mua & Thanh toán"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
