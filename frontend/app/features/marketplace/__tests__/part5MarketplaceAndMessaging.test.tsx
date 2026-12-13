import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iamApi } from "@/features/iam/api/iamApi";
import { messagingApi } from "@/features/messaging/api/messagingApi";
import { OfferCardBubble } from "@/features/messaging/components/OfferCardBubble";
import type { ChatMessage } from "@/features/messaging/types";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import ListingDetailPage from "@/routes/customer/marketplace/listing-detail";
import MessagesPage from "@/routes/customer/messages";
import { httpClient } from "@/shared/api/httpClient";
import { StompManager } from "@/shared/api/stompManager";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { marketplaceApi } from "../api/marketplaceApi";
import { BuyNowEscrowModal } from "../components/BuyNowEscrowModal";
import { ListingCard } from "../components/ListingCard";
import { normalizeDiacriticsVi } from "../data/curatedMarketplaceFallback";
import type { ListingDetail, ListingSummary } from "../types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

const SAMPLE_LISTING_UUID = "0194f111-1111-7222-8333-aaaaaaaaaaaa";
const SAMPLE_SELLER_UUID = "0194f111-2222-7333-9444-bbbbbbbbbbbb";
const SAMPLE_OFFER_UUID = "0194f111-3333-7444-a555-cccccccccccc";
const SAMPLE_CONV_UUID = "0194f111-4444-7555-b666-dddddddddddd";

const sampleListingSummary: ListingSummary = {
  listingId: SAMPLE_LISTING_UUID,
  sellerUserId: SAMPLE_SELLER_UUID,
  slug: "olympus-mju-ii-35mm-f28",
  title: "Olympus Mju II Champagne 35mm f/2.8",
  category: "POINT_AND_SHOOT",
  brand: "Olympus",
  modelName: "Mju II",
  conditionGrade: "NEAR_MINT",
  priceVnd: 8900000,
  allowPriceOffer: true,
  allowSwap: true,
  thumbnailUrl: "https://example.com/mju2.jpg",
  provinceCode: "79",
  districtCode: "760",
};

const sampleListingDetail: ListingDetail = {
  id: SAMPLE_LISTING_UUID,
  slug: "olympus-mju-ii-35mm-f28",
  title: "Olympus Mju II Champagne 35mm f/2.8",
  description: "Máy hoạt động hoàn hảo, thấu kính sạch đẹp.",
  category: "POINT_AND_SHOOT",
  brand: "Olympus",
  modelName: "Mju II",
  conditionGrade: "NEAR_MINT",
  technicalSpecs: {},
  priceVnd: 8900000,
  allowPriceOffer: true,
  allowSwap: true,
  provinceCode: "79",
  districtCode: "760",
  status: "ACTIVE",
  images: [],
  sellerProfile: {
    userId: SAMPLE_SELLER_UUID,
    fullName: "Trần Minh Hoàng",
    avgSellerRating: 4.9,
    totalCompletedSales: 12,
    itemAsDescribedRate: 98,
  },
  activeOfferCount: 0,
  isDemo: false,
};

describe("Part 5 — C2C Marketplace & Contextual Negotiation Messaging", () => {
  it("renders ListingCard with consumer Vietnamese labels and zero UUIDs or raw enum codes", () => {
    const { container } = render(
      <MemoryRouter>
        <ListingCard listing={sampleListingSummary} />
      </MemoryRouter>
    );

    const text = container.textContent || "";
    expect(text).toContain("Olympus Mju II Champagne 35mm f/2.8");
    expect(text).toContain("Máy du lịch tự động");
    expect(text).toContain("Rất đẹp (97–98%)");
    expect(text).toContain("Nhận giao lưu / đổi máy");
    expect(text).toContain("8.900.000");
    expect(text).toContain("Quận 1");

    expect(text).not.toContain(SAMPLE_LISTING_UUID);
    expect(text).not.toContain(SAMPLE_SELLER_UUID);
    expect(text).not.toContain("POINT_AND_SHOOT");
    expect(text).not.toContain("NEAR_MINT");
  });

  it("supports accent-insensitive Vietnamese search and calls marketplace presign & offer endpoints", async () => {
    expect(normalizeDiacriticsVi("Máy ngắm thẳng Đà Lạt")).toBe("may ngam thang da lat");

    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        data: {
          objectKey: "public/listings/demo.jpg",
          uploadPutUrl: "https://s3.example.com/upload",
          publicPreviewUrl: "https://cdn.example.com/demo.jpg",
          expiresInSeconds: 300,
        },
      },
    } as never);

    const presign = await marketplaceApi.presignListingImage({
      fileName: "fm2.jpg",
      contentType: "image/jpeg",
      fileSizeBytes: 204800,
    });
    expect(presign.uploadPutUrl).toBe("https://s3.example.com/upload");
    expect(postSpy).toHaveBeenCalledWith("/api/v1/marketplace/listings/images/presign", {
      fileName: "fm2.jpg",
      contentType: "image/jpeg",
      fileSizeBytes: 204800,
    });

    const patchSpy = vi.spyOn(httpClient, "patch").mockResolvedValue({
      data: {
        success: true,
        data: {
          offerId: SAMPLE_OFFER_UUID,
          listingId: SAMPLE_LISTING_UUID,
          offerType: "PRICE",
          offeredPriceVnd: 8200000,
          status: "ACCEPTED",
        },
      },
    } as never);

    const updatedOffer = await marketplaceApi.respondToOffer(SAMPLE_OFFER_UUID, {
      action: "ACCEPT",
    });
    expect(updatedOffer.status).toBe("ACCEPTED");
    expect(patchSpy).toHaveBeenCalledWith(
      `/api/v1/marketplace/offers/${SAMPLE_OFFER_UUID}`,
      { action: "ACCEPT" }
    );
  });

  it("renders OfferCardBubble cleanly without UUIDs/enums and handles Accept / Reject inside chat", async () => {
    const onRespondOffer = vi.fn().mockResolvedValue(undefined);

    const offerMessage: ChatMessage = {
      messageId: "0194f111-5555-7666-c777-eeeeeeeeeeee",
      conversationId: SAMPLE_CONV_UUID,
      senderUserId: SAMPLE_SELLER_UUID,
      messageType: "OFFER_CARD",
      content: "Thiện chí chốt giao lưu nhanh trong hôm nay",
      metadataPayload: {
        offerId: SAMPLE_OFFER_UUID,
        listingId: SAMPLE_LISTING_UUID,
        offerType: "PRICE",
        offeredPriceVnd: 8400000,
        offerStatus: "PENDING",
      },
      createdAt: "2026-11-28T10:15:00Z",
    };

    const { container } = render(
      <MemoryRouter>
        <OfferCardBubble
          message={offerMessage}
          isOwnMessage={false}
          onRespondOffer={onRespondOffer}
        />
      </MemoryRouter>
    );

    const text = container.textContent || "";
    expect(text).toContain("Đề nghị trả giá");
    expect(text).toContain("Đang chờ phản hồi");
    expect(text).toContain("8.400.000");
    expect(text).toContain("Thiện chí chốt giao lưu nhanh trong hôm nay");

    expect(text).not.toContain(SAMPLE_OFFER_UUID);
    expect(text).not.toContain(SAMPLE_LISTING_UUID);
    expect(text).not.toContain("OFFER_CARD");
    expect(text).not.toContain("PENDING");
    expect(text).not.toContain("PRICE");

    fireEvent.click(screen.getByRole("button", { name: /^Đồng ý$/i }));
    await waitFor(() => {
      expect(onRespondOffer).toHaveBeenCalledWith(SAMPLE_OFFER_UUID, {
        action: "ACCEPT",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: /^Từ chối$/i }));
    await waitFor(() => {
      expect(onRespondOffer).toHaveBeenCalledWith(SAMPLE_OFFER_UUID, {
        action: "REJECT",
      });
    });
  });

  it("publishes realtime STOMP chat messages to /app/chat.send with clientMessageId", () => {
    const publishSpy = vi.fn();
    vi.spyOn(StompManager, "getInstance").mockReturnValue({
      isSocketConnected: () => true,
      publish: publishSpy,
    } as unknown as StompManager);

    const result = messagingApi.sendRealtimeTextMessage(
      SAMPLE_CONV_UUID,
      "Máy còn đo sáng chuẩn không bạn?"
    );

    expect(result.published).toBe(true);
    expect(result.clientMessageId).toBeTruthy();
    expect(publishSpy).toHaveBeenCalledWith("/app/chat.send", {
      clientMessageId: result.clientMessageId,
      conversationId: SAMPLE_CONV_UUID,
      messageType: "TEXT",
      content: "Máy còn đo sáng chuẩn không bạn?",
    });
  });

  it("displays transparent shipping fee, total payable, and AnalogHub wallet balance inside BuyNowEscrowModal before purchase", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f111-9999-7888-8777-ffffffffffff",
      email: "buyer@analoghub.vn",
      fullName: "Nguyễn Người Mua",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(iamApi, "getMyAddresses").mockResolvedValue([
      {
        id: "addr-1",
        userId: "0194f111-9999-7888-8777-ffffffffffff",
        recipientName: "Nguyễn Người Mua",
        recipientPhone: "0909111222",
        fullAddress: "12 Nguyễn Huệ",
        provinceCode: "79",
        districtCode: "760",
        wardCode: "26734",
        isDefault: true,
      },
    ]);

    vi.spyOn(marketplaceApi, "estimateShippingFee").mockResolvedValue({
      estimatedFeeVnd: 35000,
      distanceKm: 4.5,
      provider: "LALAMOVE",
      isInterProvince: false,
    });

    vi.spyOn(ordersWalletApi, "getMyWallet").mockResolvedValue({
      walletId: "wallet-1",
      availableBalanceVnd: 9500000,
      lockedBalanceVnd: 0,
      totalBalanceVnd: 9500000,
      pendingEscrowReceivableVnd: 0,
      currency: "VND",
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <BuyNowEscrowModal
            isOpen
            onClose={() => {}}
            listing={sampleListingDetail}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/8\.935\.000/)).toBeTruthy();
      expect(screen.getByText(/9\.500\.000/)).toBeTruthy();
      expect(screen.getByText(/Đủ thanh toán/)).toBeTruthy();
    });
  });

  it("supports Mobile Master-Detail chat flow with ← Hội thoại back button and without duplicate context labels", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f111-9999-7888-8777-ffffffffffff",
      email: "buyer@analoghub.vn",
      fullName: "Nguyễn Người Mua",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(messagingApi, "getMyConversations").mockResolvedValue({
      totalUnreadConversations: 0,
      totalUnreadMessages: 0,
      pageData: {
        items: [
          {
            conversationId: SAMPLE_CONV_UUID,
            contextType: "MARKET_LISTING",
            contextReferenceId: SAMPLE_LISTING_UUID,
            contextTitle: "Olympus Mju II Champagne",
            lastMessageAt: "2026-12-05T10:00:00Z",
            myUnreadCount: 0,
            counterparty: {
              userId: SAMPLE_SELLER_UUID,
              fullName: "Trần Minh Hoàng",
            },
          },
        ],
        page: 0,
        size: 30,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
      },
    });

    vi.spyOn(messagingApi, "getConversationMessages").mockResolvedValue({
      conversationId: SAMPLE_CONV_UUID,
      contextType: "MARKET_LISTING",
      contextReferenceId: SAMPLE_LISTING_UUID,
      items: [],
      hasMore: false,
    });

    vi.spyOn(marketplaceApi, "getListingDetail").mockResolvedValue(sampleListingDetail);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/messages"]}>
          <MessagesPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Trần Minh Hoàng").length).toBeGreaterThan(0);
    });

    const aside = container.querySelector("aside");
    const detailSection = container.querySelector("section");
    // Master list visible by default on mobile; detail pane hidden on mobile until selected
    expect(aside?.className).toContain("flex");
    expect(detailSection?.className).toContain("hidden md:flex");

    fireEvent.click(aside!.querySelector("button[class*='w-full text-left']")!);

    await waitFor(() => {
      expect(aside?.className).toContain("hidden md:flex");
      expect(detailSection?.className).not.toContain("hidden md:flex");
    });

    const backBtn = screen.getByRole("button", { name: /Hội thoại/i });
    fireEvent.click(backBtn);

    expect(aside?.className).not.toContain("hidden md:flex");
  });

  it("locks Buy Now & Make Offer buttons when listing status is SOLD and displays seller reviews", async () => {
    vi.spyOn(marketplaceApi, "getListingDetail").mockResolvedValue({
      ...sampleListingDetail,
      status: "SOLD",
      sellerReviews: [
        {
          reviewId: "rev-sold-1",
          buyerFullName: "Phạm Quốc Bảo",
          rating: 5,
          itemAsDescribed: true,
          comment: "Đóng gói kỹ hai lớp xốp, cơ tốc chuẩn xác.",
          createdAt: "2026-11-20T10:00:00Z",
        },
      ],
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/marketplace/olympus-mju-ii-35mm-f28"]}>
          <Routes>
            <Route path="/marketplace/:slugOrId" element={<ListingDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Thiết bị này đã bán thành công/i)).toBeTruthy();
      expect(screen.getByText("Phạm Quốc Bảo")).toBeTruthy();
    });

    const soldBtn = screen.getByRole("button", { name: /^Đã bán$/i }) as HTMLButtonElement;
    const offerBtn = screen.getByRole("button", {
      name: /Trả giá \/ Đổi máy/i,
    }) as HTMLButtonElement;

    expect(soldBtn.disabled).toBe(true);
    expect(offerBtn.disabled).toBe(true);
    expect(screen.getByRole("button", { name: /Chia sẻ/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Báo cáo tin vi phạm/i })).toBeTruthy();
  });

  it("renders 'Lời nhắn:' for PRICE offers and 'Thiết bị giao lưu:' for SWAP offers", () => {
    const priceMsg: ChatMessage = {
      messageId: "0194f111-6666-7666-c777-eeeeeeeeeeee",
      conversationId: SAMPLE_CONV_UUID,
      senderUserId: SAMPLE_SELLER_UUID,
      messageType: "OFFER_CARD",
      content: "[Thẻ thương lượng] Đề nghị mức giá 11250000đ (PENDING)",
      metadataPayload: {
        offerId: SAMPLE_OFFER_UUID,
        listingId: SAMPLE_LISTING_UUID,
        offerType: "PRICE",
        offeredPriceVnd: 11250000,
        swapItemDescription: "giảm tí đi anh ơi",
        offerStatus: "PENDING",
      },
      createdAt: "2026-12-13T02:20:00Z",
    };

    const { rerender, container } = render(
      <MemoryRouter>
        <OfferCardBubble message={priceMsg} isOwnMessage={true} />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("Lời nhắn: giảm tí đi anh ơi");
    expect(container.textContent).not.toContain("Thiết bị giao lưu:");

    rerender(
      <MemoryRouter>
        <OfferCardBubble
          message={{
            ...priceMsg,
            metadataPayload: { ...priceMsg.metadataPayload, offerType: "SWAP_WITH_CASH" },
          }}
          isOwnMessage={true}
        />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("Thiết bị giao lưu: giảm tí đi anh ơi");
  });

  it("collapses duplicate OFFER_CARD messages sharing the same offerId into one card in MessagesPage", async () => {
    const buyerId = "0194f111-9999-7888-8777-ffffffffffff";
    useAuthStore.getState().setAuth("jwt-token", {
      id: buyerId,
      email: "buyer@analoghub.vn",
      fullName: "Gia Huy Phan",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(messagingApi, "getMyConversations").mockResolvedValue({
      totalUnreadConversations: 0,
      totalUnreadMessages: 0,
      pageData: {
        items: [
          {
            conversationId: SAMPLE_CONV_UUID,
            contextType: "MARKET_LISTING",
            contextReferenceId: SAMPLE_LISTING_UUID,
            contextTitle: "Nikon Nikkor 85mm f/1.4 AI-S",
            lastMessageAt: "2026-12-13T02:20:05Z",
            myUnreadCount: 0,
            counterparty: {
              userId: SAMPLE_SELLER_UUID,
              fullName: "Hoàng Hoàng Tú",
            },
          },
        ],
        page: 0,
        size: 30,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
      },
    });

    vi.spyOn(messagingApi, "getConversationMessages").mockResolvedValue({
      conversationId: SAMPLE_CONV_UUID,
      contextType: "MARKET_LISTING",
      contextReferenceId: SAMPLE_LISTING_UUID,
      items: [
        {
          messageId: "msg-offer-pending",
          conversationId: SAMPLE_CONV_UUID,
          senderUserId: buyerId,
          messageType: "OFFER_CARD",
          content: "[Thẻ thương lượng] Đề nghị mức giá 11250000đ (PENDING)",
          metadataPayload: {
            offerId: SAMPLE_OFFER_UUID,
            listingId: SAMPLE_LISTING_UUID,
            offerType: "PRICE",
            offeredPriceVnd: 11250000,
            swapItemDescription: "giảm tí đi a zai",
            offerStatus: "PENDING",
          },
          createdAt: "2026-12-13T02:20:00Z",
        },
        {
          messageId: "msg-offer-cancelled",
          conversationId: SAMPLE_CONV_UUID,
          senderUserId: buyerId,
          messageType: "OFFER_CARD",
          content: "[Thẻ thương lượng] Đề nghị mức giá 11250000đ (CANCELLED)",
          metadataPayload: {
            offerId: SAMPLE_OFFER_UUID,
            listingId: SAMPLE_LISTING_UUID,
            offerType: "PRICE",
            offeredPriceVnd: 11250000,
            swapItemDescription: null,
            offerStatus: "CANCELLED",
          },
          createdAt: "2026-12-13T02:20:05Z",
        },
      ],
      hasMore: false,
    });

    vi.spyOn(marketplaceApi, "getListingDetail").mockResolvedValue(sampleListingDetail);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[`/messages?conversation=${SAMPLE_CONV_UUID}`]}>
          <MessagesPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Đã rút đề nghị")).toHaveLength(1);
    });
    expect(screen.getByText(/giảm tí đi a zai/i)).toBeTruthy();
  });
});
