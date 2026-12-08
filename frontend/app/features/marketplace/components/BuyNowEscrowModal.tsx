import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MapPin, Plus, ShieldCheck, Truck, Wallet } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { bookingApi } from "@/features/booking/api/bookingApi";
import type { CreateCheckoutRequest } from "@/features/booking/types";
import { iamApi } from "@/features/iam/api/iamApi";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";
import { formatLocationArea, VN_PROVINCES } from "@/shared/utils/vnLocations";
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
  const queryClient = useQueryClient();

  const acceptedOffer =
    listing.viewerActiveOffer?.status?.toUpperCase() === "ACCEPTED"
      ? listing.viewerActiveOffer
      : null;

  const effectiveItemPrice =
    acceptedOffer?.offeredPriceVnd && acceptedOffer.offeredPriceVnd > 0
      ? acceptedOffer.offeredPriceVnd
      : listing.priceVnd;

  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [deliveryProvider, setDeliveryProvider] =
    useState<DeliveryProviderCode>("LALAMOVE");
  const [gatewayProvider, setGatewayProvider] = useState<"VNPAY" | "INTERNAL_WALLET">(
    "VNPAY"
  );
  const [buyerNote, setBuyerNote] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<MarketOrderCreatedResult | null>(null);

  // Quick address form if user has none saved
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [addrProvince, setAddrProvince] = useState("79");
  const [addrDistrict, setAddrDistrict] = useState("760");
  const [addrWard, setAddrWard] = useState("26734");

  const addressesQuery = useQuery({
    queryKey: queryKeys.iam.addresses(),
    queryFn: iamApi.getMyAddresses,
    enabled: isOpen && isAuthenticated && !listing.isDemo,
  });

  const addresses = addressesQuery.data || [];

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setCreatedOrder(null);
    setShowNewAddressForm(false);
  }, [isOpen]);

  useEffect(() => {
    if (addresses.length > 0 && !addresses.some((a) => a.id === selectedAddressId)) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setSelectedAddressId(def.id);
    }
  }, [addresses, selectedAddressId]);

  const districtOptions = useMemo(() => {
    const prov = VN_PROVINCES.find((p) => p.code === addrProvince);
    return prov?.districts || [];
  }, [addrProvince]);

  const wardOptions = useMemo(() => {
    const dist = districtOptions.find((d) => d.code === addrDistrict);
    return dist?.wards || [];
  }, [districtOptions, addrDistrict]);

  const createAddressMutation = useMutation({
    mutationFn: () =>
      iamApi.createAddress({
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim(),
        fullAddress: fullAddress.trim(),
        provinceCode: addrProvince,
        districtCode: addrDistrict,
        wardCode: addrWard,
        isDefault: addresses.length === 0,
      }),
    onSuccess: (addr) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.iam.addresses() });
      setSelectedAddressId(addr.id);
      setShowNewAddressForm(false);
      notifySuccess("Đã thêm địa chỉ nhận hàng");
    },
    onError: (err) => {
      setErrorMsg(parseApiError(err));
    },
  });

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
        paymentPurpose: (order.paymentPurpose as CreateCheckoutRequest["paymentPurpose"]) || "MARKETPLACE_ORDER",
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

          {/* Price summary */}
          <div className="rounded-xl bg-surface border border-border p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-ink-muted">
                {acceptedOffer ? "Giá đã chốt theo thỏa thuận" : "Giá niêm yết thiết bị"}
              </p>
              <p className="text-xl font-semibold text-terracotta-cta">
                {formatVnd(effectiveItemPrice)}
              </p>
            </div>
            {acceptedOffer && <Badge variant="sage">Áp dụng giá đã đồng ý</Badge>}
          </div>

          {/* Address picker */}
          {!listing.isDemo && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink-secondary inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  Địa chỉ nhận thiết bị *
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewAddressForm((v) => !v)}
                  className="text-xs font-medium text-terracotta-cta hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showNewAddressForm ? "Đóng form" : "Thêm địa chỉ mới"}</span>
                </button>
              </div>

              {addresses.length > 0 ? (
                <Select
                  options={addresses.map((addr) => ({
                    value: addr.id,
                    label: `${addr.recipientName} (${addr.recipientPhone}) — ${addr.fullAddress}, ${formatLocationArea(addr.provinceCode, addr.districtCode, addr.wardCode)}`,
                  }))}
                  value={selectedAddressId}
                  onChange={(e) => setSelectedAddressId(e.target.value)}
                />
              ) : !showNewAddressForm ? (
                <p className="text-xs text-ink-muted bg-surface border border-border rounded-xl p-3">
                  Bạn chưa có địa chỉ giao hàng nào. Hãy bấm &quot;Thêm địa chỉ mới&quot; bên trên.
                </p>
              ) : null}

              {showNewAddressForm && (
                <div className="rounded-xl bg-surface border border-border p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="Người nhận"
                      placeholder="Nguyễn Văn A"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                    />
                    <Input
                      label="Số điện thoại"
                      placeholder="0901234567"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Select
                      label="Tỉnh / TP"
                      options={VN_PROVINCES.map((p) => ({ value: p.code, label: p.name }))}
                      value={addrProvince}
                      onChange={(e) => {
                        const nextProv = e.target.value;
                        setAddrProvince(nextProv);
                        const p = VN_PROVINCES.find((item) => item.code === nextProv);
                        const firstDist = p?.districts[0];
                        setAddrDistrict(firstDist?.code || "");
                        setAddrWard(firstDist?.wards[0]?.code || "");
                      }}
                    />
                    <Select
                      label="Quận / Huyện"
                      options={districtOptions.map((d) => ({ value: d.code, label: d.name }))}
                      value={addrDistrict}
                      onChange={(e) => {
                        const nextDist = e.target.value;
                        setAddrDistrict(nextDist);
                        const d = districtOptions.find((item) => item.code === nextDist);
                        setAddrWard(d?.wards[0]?.code || "");
                      }}
                    />
                    <Select
                      label="Phường / Xã"
                      options={wardOptions.map((w) => ({ value: w.code, label: w.name }))}
                      value={addrWard}
                      onChange={(e) => setAddrWard(e.target.value)}
                    />
                  </div>
                  <Input
                    label="Số nhà, tên đường"
                    placeholder="123 Lê Lợi"
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      isLoading={createAddressMutation.isPending}
                      onClick={() => createAddressMutation.mutate()}
                      disabled={!recipientName.trim() || !recipientPhone.trim() || !fullAddress.trim()}
                    >
                      Lưu địa chỉ này
                    </Button>
                  </div>
                </div>
              )}
            </div>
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

          <Textarea
            label="Lời nhắn cho người bán khi đóng gói (tùy chọn)"
            rows={2}
            placeholder="Ví dụ: Nhờ bạn bọc kỹ chống sốc hai lớp và chụp ảnh số seri trước khi giao..."
            value={buyerNote}
            onChange={(e) => setBuyerNote(e.target.value)}
          />

          <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              {gatewayProvider === "INTERNAL_WALLET" ? (
                <Wallet className="w-4 h-4" />
              ) : (
                <Truck className="w-4 h-4" />
              )}
              Phí vận chuyển ước tính sẽ hiển thị rõ trước khi trừ tiền
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5">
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
