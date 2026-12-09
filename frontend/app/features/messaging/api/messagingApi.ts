import axios from "axios";
import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { StompManager } from "@/shared/api/stompManager";
import { uploadFileToPresignedUrl } from "@/shared/utils/presignedUpload";
import { generateUuidV7 } from "@/shared/utils/uuid";
import type { PresignedImageUpload } from "@/features/marketplace/types";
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

  async uploadChatImageToS3(
    conversationId: string,
    file: File
  ): Promise<{ objectKey: string; imageUrl: string }> {
    // TODO(backend-phase): Switch fallback from listing image presign once dedicated /conversations/{id}/attachments/presign is exposed
    let presigned: PresignedImageUpload;
    try {
      const { data } = await httpClient.post<ApiResponse<PresignedImageUpload>>(
        `/api/v1/conversations/${encodeURIComponent(conversationId)}/attachments/presign`,
        {
          fileName: file.name,
          contentType: file.type || "image/jpeg",
          fileSizeBytes: file.size,
        }
      );
      presigned = unwrapApiData(data);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const { data } = await httpClient.post<ApiResponse<PresignedImageUpload>>(
          "/api/v1/marketplace/listings/images/presign",
          {
            fileName: file.name,
            contentType: file.type || "image/jpeg",
            fileSizeBytes: file.size,
          }
        );
        presigned = unwrapApiData(data);
      } else {
        throw err;
      }
    }

    await uploadFileToPresignedUrl(presigned.uploadPutUrl, file);

    return {
      objectKey: presigned.objectKey,
      imageUrl: presigned.publicPreviewUrl,
    };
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

  sendRealtimeImageMessage(
    conversationId: string,
    imageUrl: string,
    objectKey: string,
    caption?: string
  ): { clientMessageId: string; published: boolean } {
    const clientMessageId = generateUuidV7();
    const manager = StompManager.getInstance();
    const connected = manager.isSocketConnected();

    if (connected) {
      manager.publish("/app/chat.send", {
        clientMessageId,
        conversationId,
        messageType: "IMAGE",
        content: caption?.trim() || imageUrl,
        metadataPayload: {
          imageUrl,
          objectKey,
        },
      });
    }

    return {
      clientMessageId,
      published: connected,
    };
  },
};
