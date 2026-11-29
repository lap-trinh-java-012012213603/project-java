import type { ChatMessage, ConversationSummary } from "../types";

const CONTEXT_LABELS: Record<string, string> = {
  MARKET_LISTING: "Trao đổi thiết bị",
  MARKET_ORDER: "Đơn mua máy ảnh",
  LAB_ORDER: "Đơn tráng & quét phim",
};

export function formatConversationContextLabel(contextType?: string | null): string {
  if (!contextType) return "Hội thoại";
  return CONTEXT_LABELS[contextType.toUpperCase()] || "Hội thoại";
}

const MIN_MS = 60 * 1000;

export const CURATED_CONVERSATIONS: ConversationSummary[] = [
  {
    conversationId: "demo-conv-nikon-fm2n",
    contextType: "MARKET_LISTING",
    contextReferenceId: "demo-listing-nikon-fm2n",
    contextTitle: "Nikon FM2n Chrome kèm ống kính Nikkor 50mm f/1.4 AI-S",
    lastMessageAt: new Date(Date.now() - 8 * MIN_MS).toISOString(),
    myUnreadCount: 1,
    counterparty: {
      userId: "demo-seller-minh-quan",
      fullName: "Nguyễn Minh Quân",
      avatarUrl: null,
    },
    lastMessagePreview: {
      messageId: "demo-msg-fm2-3",
      conversationId: "demo-conv-nikon-fm2n",
      senderUserId: "demo-seller-minh-quan",
      messageType: "OFFER_CARD",
      content: "Đã gửi đề nghị thương lượng giá cho Nikon FM2n Chrome",
      metadataPayload: {
        offerId: "demo-offer-fm2-1",
        listingId: "demo-listing-nikon-fm2n",
        offerType: "PRICE",
        offeredPriceVnd: 8400000,
        offerStatus: "PENDING",
      },
      createdAt: new Date(Date.now() - 8 * MIN_MS).toISOString(),
    },
    isDemo: true,
  },
  {
    conversationId: "demo-conv-lab-saigon",
    contextType: "LAB_ORDER",
    contextReferenceId: "demo-lab-saigon",
    contextTitle: "Đơn tráng C-41 — Kodak Gold 200 (2 cuộn)",
    lastMessageAt: new Date(Date.now() - 120 * MIN_MS).toISOString(),
    myUnreadCount: 0,
    counterparty: {
      userId: "demo-lab-staff",
      fullName: "Nắng Film Lab — Kỹ thuật viên",
      avatarUrl: null,
    },
    lastMessagePreview: {
      messageId: "demo-msg-lab-2",
      conversationId: "demo-conv-lab-saigon",
      senderUserId: "demo-lab-staff",
      messageType: "TEXT",
      content: "Tiệm đã nhận 2 cuộn phim của bạn rồi ạ, dự kiến tối nay xong màu nhé!",
      createdAt: new Date(Date.now() - 120 * MIN_MS).toISOString(),
    },
    isDemo: true,
  },
];

export const CURATED_MESSAGES_BY_CONV: Record<string, ChatMessage[]> = {
  "demo-conv-nikon-fm2n": [
    {
      messageId: "demo-msg-fm2-1",
      conversationId: "demo-conv-nikon-fm2n",
      senderUserId: "current-viewer-demo",
      messageType: "TEXT",
      content:
        "Chào bạn, bộ Nikon FM2n này đo sáng còn nhạy ở điều kiện chiều tối không ạ?",
      createdAt: new Date(Date.now() - 25 * MIN_MS).toISOString(),
    },
    {
      messageId: "demo-msg-fm2-2",
      conversationId: "demo-conv-nikon-fm2n",
      senderUserId: "demo-seller-minh-quan",
      messageType: "TEXT",
      content:
        "Dạ còn nhạy chuẩn bạn nhé, đèn LED hiện rất rõ. Mình có bao test qua 1 cuộn phim trong 72h nhận máy.",
      createdAt: new Date(Date.now() - 16 * MIN_MS).toISOString(),
    },
    {
      messageId: "demo-msg-fm2-3",
      conversationId: "demo-conv-nikon-fm2n",
      senderUserId: "demo-seller-minh-quan",
      messageType: "OFFER_CARD",
      content: "Đề nghị giá giao lưu thiện chí",
      metadataPayload: {
        offerId: "demo-offer-fm2-1",
        listingId: "demo-listing-nikon-fm2n",
        offerType: "PRICE",
        offeredPriceVnd: 8400000,
        offerStatus: "PENDING",
      },
      createdAt: new Date(Date.now() - 8 * MIN_MS).toISOString(),
    },
  ],
  "demo-conv-lab-saigon": [
    {
      messageId: "demo-msg-lab-1",
      conversationId: "demo-conv-lab-saigon",
      senderUserId: "current-viewer-demo",
      messageType: "TEXT",
      content: "Chào tiệm, mình vừa gửi 2 cuộn Kodak Gold 200 qua shipper ạ.",
      createdAt: new Date(Date.now() - 150 * MIN_MS).toISOString(),
    },
    {
      messageId: "demo-msg-lab-2",
      conversationId: "demo-conv-lab-saigon",
      senderUserId: "demo-lab-staff",
      messageType: "TEXT",
      content: "Tiệm đã nhận 2 cuộn phim của bạn rồi ạ, dự kiến tối nay xong màu nhé!",
      createdAt: new Date(Date.now() - 120 * MIN_MS).toISOString(),
    },
  ],
};
