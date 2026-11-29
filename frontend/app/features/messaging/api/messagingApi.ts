import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { StompManager } from "@/shared/api/stompManager";
import { generateUuidV7 } from "@/shared/utils/uuid";
import type {
  ConversationDetailResult,
  ConversationInboxPage,
  CursorMessagePage,
  OpenConversationInput,
} from "../types";

export const messagingApi = {
  async openOrGetConversation(
    input: OpenConversationInput
  ): Promise<ConversationDetailResult> {
    const { data } = await httpClient.post<ApiResponse<ConversationDetailResult>>(
      "/api/v1/conversations",
      input
    );
    return unwrapApiData(data);
  },

  async getMyConversations(params?: {
    contextType?: string;
    unreadOnly?: boolean;
    page?: number;
    size?: number;
  }): Promise<ConversationInboxPage> {
    const { data } = await httpClient.get<ApiResponse<ConversationInboxPage>>(
      "/api/v1/conversations",
      {
        params: {
          contextType: params?.contextType || undefined,
          unreadOnly: params?.unreadOnly || false,
          page: params?.page ?? 0,
          size: params?.size ?? 30,
        },
      }
    );
    return unwrapApiData(data);
  },

  async getConversationMessages(
    conversationId: string,
    params?: { beforeCursor?: string; limit?: number }
  ): Promise<CursorMessagePage> {
    const { data } = await httpClient.get<ApiResponse<CursorMessagePage>>(
      `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        params: {
          beforeCursor: params?.beforeCursor || undefined,
          limit: params?.limit ?? 40,
        },
      }
    );
    return unwrapApiData(data);
  },

  async markConversationAsRead(conversationId: string): Promise<void> {
    await httpClient.patch(
      `/api/v1/conversations/${encodeURIComponent(conversationId)}/read`
    );
  },

  sendRealtimeTextMessage(
    conversationId: string,
    content: string
  ): { clientMessageId: string; published: boolean } {
    const clientMessageId = generateUuidV7();
    const manager = StompManager.getInstance();
    const connected = manager.isSocketConnected();

    if (connected) {
      manager.publish("/app/chat.send", {
        clientMessageId,
        conversationId,
        messageType: "TEXT",
        content: content.trim(),
      });
    }

    return {
      clientMessageId,
      published: connected,
    };
  },
};
