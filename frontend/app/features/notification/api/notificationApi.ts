import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";

export interface NotificationItem {
  id: string;
  notificationType: string;
  title: string;
  body: string;
  actionPayload?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPage {
  unreadCount: number;
  items: NotificationItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export const notificationApi = {
  async listMyNotifications(params?: {
    unreadOnly?: boolean;
    page?: number;
    size?: number;
  }): Promise<NotificationPage> {
    const { data } = await httpClient.get<ApiResponse<NotificationPage>>(
      "/api/v1/notifications",
      { params }
    );
    return unwrapApiData(data);
  },

  async markAsRead(id: string): Promise<void> {
    await httpClient.patch(`/api/v1/notifications/${id}/read`);
  },

  async markAllAsRead(): Promise<void> {
    await httpClient.patch("/api/v1/notifications/read-all");
  },
};
