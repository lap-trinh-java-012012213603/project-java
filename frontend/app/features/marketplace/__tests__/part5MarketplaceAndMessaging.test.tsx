import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfferCardBubble } from "@/features/messaging/components/OfferCardBubble";
import { messagingApi } from "@/features/messaging/api/messagingApi";
import type { ChatMessage } from "@/features/messaging/types";
import { httpClient } from "@/shared/api/httpClient";
import { StompManager } from "@/shared/api/stompManager";
import { marketplaceApi } from "../api/marketplaceApi";
import { ListingCard } from "../components/ListingCard";
import { normalizeDiacriticsVi } from "../data/curatedMarketplaceFallback";
import type { ListingSummary } from "../types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

    // Consumer-only privacy assertions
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

    // Ensure zero technical leaks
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
});
