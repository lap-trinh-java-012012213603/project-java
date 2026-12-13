import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, HandCoins } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Tabs } from "@/shared/components/ui/Tabs";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";
import { marketplaceApi } from "../api/marketplaceApi";
import type { ListingDetail, OfferType } from "../types";

export interface MakeOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  listing: ListingDetail;
}

export const MakeOfferModal: React.FC<MakeOfferModalProps> = ({
  isOpen,
  onClose,
  listing,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const defaultTab: OfferType = listing.allowPriceOffer ? "PRICE" : "SWAP";
  const [offerType, setOfferType] = useState<OfferType>(defaultTab);
  const [offeredPriceVnd, setOfferedPriceVnd] = useState("");
  const [swapOfferedListingId, setSwapOfferedListingId] = useState("");
  const [swapItemDescription, setSwapItemDescription] = useState("");
  const [cashTopupVnd, setCashTopupVnd] = useState("");
  const [messageToSeller, setMessageToSeller] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setOfferType(listing.allowPriceOffer ? "PRICE" : "SWAP");
    setOfferedPriceVnd(String(Math.round(listing.priceVnd * 0.9)));
    setSwapOfferedListingId("");
    setSwapItemDescription("");
    setCashTopupVnd("");
    setMessageToSeller("");
  }, [isOpen, listing]);

  const myListingsQuery = useQuery({
    queryKey: queryKeys.marketplace.myListings(),
    queryFn: () => marketplaceApi.getMyListings(0, 20),
    enabled: isOpen && isAuthenticated && offerType !== "PRICE",
  });

  const publishedMyListings = (myListingsQuery.data?.items || []).filter(
    (item) =>
      (!item.status || item.status === "PUBLISHED") &&
      (item.id || item.listingId) !== listing.id
  );

  const tabItems = [
    ...(listing.allowPriceOffer
      ? [{ id: "PRICE", label: "Trả giá tiền mặt" }]
      : []),
    ...(listing.allowSwap
      ? [
          { id: "SWAP", label: "Đổi ngang máy" },
          { id: "SWAP_WITH_CASH", label: "Đổi máy + Bù tiền" },
        ]
      : []),
  ];

  const offerMutation = useMutation({
    mutationFn: async () => {
      if (listing.isDemo) {
        return { conversationId: "demo-conv-nikon-fm2n" };
      }
      return marketplaceApi.submitOffer(listing.id, {
        offerType,
        offeredPriceVnd:
          offerType === "PRICE" ? Number(offeredPriceVnd) : undefined,
        swapOfferedListingId:
          offerType !== "PRICE" && swapOfferedListingId
            ? swapOfferedListingId
            : undefined,
        swapItemDescription:
          offerType !== "PRICE" ? swapItemDescription.trim() : undefined,
        cashTopupVnd:
          offerType === "SWAP_WITH_CASH" ? Number(cashTopupVnd) : undefined,
        messageToSeller: messageToSeller.trim() || undefined,
      });
    },
    onSuccess: (res) => {
      notifySuccess(
        "Đã gửi đề nghị thương lượng",
        "Thẻ đề nghị đã được chuyển vào cuộc trò chuyện với người bán."
      );
      onClose();
      navigate(`/messages?conversation=${res.conversationId}`);
    },
    onError: (err) => {
      setErrorMsg(parseApiError(err));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isAuthenticated && !listing.isDemo) {
      notifyError("Vui lòng đăng nhập để gửi đề nghị thương lượng");
      onClose();
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }

    if (offerType === "PRICE") {
      const price = Number(offeredPriceVnd);
      const minAllowed = Math.ceil(listing.priceVnd * 0.5);
      if (
        !Number.isFinite(price) ||
        price < Math.max(10000, minAllowed) ||
        price >= listing.priceVnd
      ) {
        setErrorMsg(
          `Mức giá đề xuất cần từ ${formatVnd(Math.max(10000, minAllowed))} đến thấp hơn ${formatVnd(listing.priceVnd)}.`
        );
        return;
      }
    } else {
      if (swapItemDescription.trim().length < 20) {
        setErrorMsg(
          "Vui lòng mô tả thiết bị muốn đem ra giao lưu tối thiểu 20 ký tự (ngoại hình, cơ tốc, kính)."
        );
        return;
      }
      if (offerType === "SWAP_WITH_CASH") {
        const topup = Number(cashTopupVnd);
        if (!Number.isFinite(topup) || topup <= 0) {
          setErrorMsg("Vui lòng nhập số tiền bù thêm lớn hơn 0 ₫.");
          return;
        }
      }
    }

    offerMutation.mutate();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Trả giá / Đề nghị giao lưu thiết bị"
      description={`Giá niêm yết hiện tại: ${formatVnd(listing.priceVnd)}`}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl bg-brick-bg border border-brick-text/30 px-4 py-3 text-xs sm:text-sm text-brick-text">
            {errorMsg}
          </div>
        )}

        {tabItems.length > 1 && (
          <Tabs
            items={tabItems}
            value={offerType}
            onChange={(val) => setOfferType(val as OfferType)}
          />
        )}

        {offerType === "PRICE" ? (
          <Input
            label="Mức giá bạn đề xuất (VNĐ)"
            type="number"
            required
            min={Math.max(10000, Math.ceil(listing.priceVnd * 0.5))}
            max={listing.priceVnd - 1000}
            step={50000}
            helperText={`Gợi ý hợp lệ từ ${formatVnd(Math.ceil(listing.priceVnd * 0.5))} đến dưới giá niêm yết`}
            value={offeredPriceVnd}
            onChange={(e) => setOfferedPriceVnd(e.target.value)}
            leftIcon={<HandCoins className="w-4 h-4" />}
          />
        ) : (
          <div className="space-y-3">
            {publishedMyListings.length > 0 && (
              <Select
                label="Chọn tin đang rao của bạn để đổi (tùy chọn)"
                value={swapOfferedListingId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  setSwapOfferedListingId(chosenId);
                  const found = publishedMyListings.find(
                    (i) => (i.id || i.listingId) === chosenId
                  );
                  if (found && !swapItemDescription.trim()) {
                    setSwapItemDescription(
                      `${found.title} — ${found.brand} ${found.modelName}`
                    );
                  }
                }}
                options={[
                  { value: "", label: "Tự nhập mô tả thiết bị ngoài tin đăng" },
                  ...publishedMyListings.map((item) => ({
                    value: item.id || item.listingId,
                    label: `${item.title} (${formatVnd(item.priceVnd)})`,
                  })),
                ]}
              />
            )}

            <Textarea
              label="Mô tả thiết bị bạn muốn đem giao lưu *"
              rows={3}
              required
              placeholder="Ghi rõ tên máy/ống kính, ngoại hình, hoạt động cơ tốc và phụ kiện đi kèm (tối thiểu 20 ký tự)..."
              value={swapItemDescription}
              onChange={(e) => setSwapItemDescription(e.target.value)}
            />

            {offerType === "SWAP_WITH_CASH" && (
              <Input
                label="Số tiền bạn bù thêm (VNĐ) *"
                type="number"
                required
                min={10000}
                step={50000}
                placeholder="1500000"
                value={cashTopupVnd}
                onChange={(e) => setCashTopupVnd(e.target.value)}
                leftIcon={<ArrowLeftRight className="w-4 h-4" />}
              />
            )}
          </div>
        )}

        <Textarea
          label="Lời nhắn gửi người bán (tùy chọn)"
          rows={2}
          placeholder="Ví dụ: Mình có thể ghé xem trực tiếp hoặc giao dịch bảo vệ 72h qua AnalogHub..."
          value={messageToSeller}
          onChange={(e) => setMessageToSeller(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" isLoading={offerMutation.isPending}>
            Gửi đề nghị thương lượng
          </Button>
        </div>
      </form>
    </Modal>
  );
};
