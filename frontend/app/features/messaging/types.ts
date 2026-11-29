export type ConversationContextType = "MARKET_LISTING" | "MARKET_ORDER" | "LAB_ORDER";

export interface OpenConversationInput {
  contextType: ConversationContextType;
  contextReferenceId: string;
  recipientUserId: string;
  contextTitleSnapshot?: string;
  initialMessage?: string;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderUserId: string;
  messageType: "TEXT" | "IMAGE" | "OFFER_CARD" | "SYSTEM_NOTICE" | string;
  content: string;
  metadataPayload?: Record<string, unknown> | null;
  createdAt: string;
  pending?: boolean;
}

export interface ConversationCounterparty {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
}

export interface ConversationSummary {
  conversationId: string;
  contextType: string;
  contextReferenceId: string;
  contextTitle?: string;
  lastMessageAt: string;
  myUnreadCount: number;
  myLastReadAt?: string | null;
  counterparty: ConversationCounterparty;
  lastMessagePreview?: ChatMessage | null;
  isDemo?: boolean;
}

export interface ConversationInboxPage {
  totalUnreadConversations: number;
  totalUnreadMessages: number;
  pageData: {
    items: ConversationSummary[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
    hasNext: boolean;
  };
}

export interface ConversationDetailResult {
  conversationId: string;
  createdNew: boolean;
  contextType: string;
  contextReferenceId: string;
  lastMessageAt: string;
  unreadCount: number;
  participants: Array<{
    userId: string;
    fullName: string;
    avatarUrl?: string | null;
    lastReadAt?: string | null;
  }>;
  lastMessage?: ChatMessage | null;
}

export interface CursorMessagePage {
  conversationId: string;
  contextType: string;
  contextReferenceId: string;
  items: ChatMessage[];
  nextBeforeCursor?: string | null;
  hasMore: boolean;
}

export interface StompChatEvent {
  eventType: string;
  clientMessageId?: string | null;
  message?: {
    messageId: string;
    conversationId: string;
    contextType: string;
    contextReferenceId: string;
    sender?: {
      userId: string;
      fullName: string;
      avatarUrl?: string | null;
    } | null;
    messageType: string;
    content: string;
    metadataPayload?: Record<string, unknown> | null;
    createdAt: string;
  } | null;
}
