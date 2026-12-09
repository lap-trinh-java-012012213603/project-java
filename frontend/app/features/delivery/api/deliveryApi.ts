import axios from "axios";
import type { PresignedImageUpload } from "@/features/marketplace/types";
import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { uploadFileToPresignedUrl } from "@/shared/utils/presignedUpload";
import type {
  AcceptDeliveryTaskInput,
  AvailableDeliveryTask,
  DeliveryContactPoint,
  DeliveryTaskAcceptedResult,
  DeliveryTaskStatusUpdatedResult,
  DriverLocationUpdatedResult,
  DriverLocationUpdateInput,
  UpdateDeliveryTaskStatusInput,
} from "../types";

function normalizeContactPoint(raw?: Record<string, unknown> | DeliveryContactPoint | null): DeliveryContactPoint {
  if (!raw) return {};
  const rec = raw as Record<string, unknown>;
  return {
    contactName:
      typeof rec.contactName === "string"
        ? rec.contactName
        : typeof rec.recipientName === "string"
          ? rec.recipientName
          : undefined,
    contactPhone:
      typeof rec.contactPhone === "string"
        ? rec.contactPhone
        : typeof rec.recipientPhone === "string"
          ? rec.recipientPhone
          : undefined,
    fullAddress: typeof rec.fullAddress === "string" ? rec.fullAddress : undefined,
    latitude: typeof rec.latitude === "number" ? rec.latitude : undefined,
    longitude: typeof rec.longitude === "number" ? rec.longitude : undefined,
  };
}

export const PREVIEW_ACTIVE_DELIVERY_TASK: AvailableDeliveryTask = {
  taskId: "01950000-0000-7000-8000-000000000101",
  externalTrackingId: "LAB-20261205-018",
  orderCodeLabel: "LAB-20261205-018",
  referenceType: "LAB_ORDER",
  referenceId: "01950000-0000-7000-8000-000000000901",
  direction: "CUSTOMER_TO_LAB",
  provider: "INTERNAL_DRIVER",
  status: "DRIVER_ASSIGNED",
  shippingFeeVnd: 32000,
  distanceToPickupKm: 1.1,
  estimatedRouteDistanceKm: 3.2,
  itemSummaryVi: "3 cuộn phim 35mm (Kodak Portra 400 & CineStill 800T)",
  pickupContactAddress: {
    contactName: "Nguyễn Minh Quân",
    contactPhone: "0909123456",
    fullAddress: "42 Võ Văn Tần, Quận 3, TP. Hồ Chí Minh",
    latitude: 10.7765,
    longitude: 106.6885,
  },
  dropoffContactAddress: {
    contactName: "Saigon Analog Lab",
    contactPhone: "0909888999",
    fullAddress: "18Bis/22 Nguyễn Thị Minh Khai, Quận 1, TP. Hồ Chí Minh",
    latitude: 10.7875,
    longitude: 106.7052,
  },
  createdAt: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
  isPreviewFallback: true,
};

export const PREVIEW_NEARBY_TASKS: AvailableDeliveryTask[] = [
  {
    taskId: "01950000-0000-7000-8000-000000000102",
    orderCodeLabel: "LAB-20261205-024",
    referenceType: "LAB_ORDER",
    referenceId: "01950000-0000-7000-8000-000000000902",
    direction: "CUSTOMER_TO_LAB",
    provider: "INTERNAL_DRIVER",
    status: "PENDING_ASSIGNMENT",
    shippingFeeVnd: 28000,
    distanceToPickupKm: 1.4,
    estimatedRouteDistanceKm: 2.9,
    itemSummaryVi: "Lấy 2 cuộn phim 120mm gửi buồng tối",
    pickupContactAddress: {
      contactName: "Lê Hoàng Nam",
      contactPhone: "0918111222",
      fullAddress: "15 Lý Tự Trọng, Quận 1",
      latitude: 10.7798,
      longitude: 106.7012,
    },
    dropoffContactAddress: {
      contactName: "Lomo Film Lab",
      contactPhone: "0903555666",
      fullAddress: "68 Ngô Tất Tố, Bình Thạnh",
      latitude: 10.7918,
      longitude: 106.7124,
    },
    createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    isPreviewFallback: true,
  },
  {
    taskId: "01950000-0000-7000-8000-000000000103",
    orderCodeLabel: "LAB-20261205-031",
    referenceType: "LAB_ORDER",
    referenceId: "01950000-0000-7000-8000-000000000903",
    direction: "LAB_TO_CUSTOMER",
    provider: "INTERNAL_DRIVER",
    status: "PENDING_ASSIGNMENT",
    shippingFeeVnd: 35000,
    distanceToPickupKm: 2.1,
    estimatedRouteDistanceKm: 4.3,
    itemSummaryVi: "Trả 4 cuộn phim âm bản đã tráng xong",
    pickupContactAddress: {
      contactName: "CropLab Sài Gòn",
      contactPhone: "0907333444",
      fullAddress: "214 Nguyễn Đình Chiểu, Quận 3",
      latitude: 10.7745,
      longitude: 106.6871,
    },
    dropoffContactAddress: {
      contactName: "Trần Thu Hà",
      contactPhone: "0938777888",
      fullAddress: "102 Thành Thái, Quận 10",
      latitude: 10.7712,
      longitude: 106.6654,
    },
    createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    isPreviewFallback: true,
  },
];

export const deliveryApi = {
  async getAvailableTasks(params?: {
    lat?: number;
    lon?: number;
    radiusKm?: number;
    direction?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AvailableDeliveryTask>> {
    // TODO(backend-phase): Remove preview fallback once BookingOrderCreated auto-dispatches DeliveryFacade.createDeliveryTask
    try {
      const { data } = await httpClient.get<
        ApiResponse<PageResponse<AvailableDeliveryTask>>
      >("/api/v1/delivery/tasks/available", {
        params: {
          lat: params?.lat ?? 10.7769,
          lon: params?.lon ?? 106.7009,
          radiusKm: params?.radiusKm ?? 10.0,
          direction: params?.direction || undefined,
          page: params?.page ?? 0,
          size: params?.size ?? 20,
        },
      });
      const pageData = normalizePageResponse(unwrapApiData(data));
      const normalizedItems = (pageData.items || []).map((item) => ({
        ...item,
        pickupContactAddress: normalizeContactPoint(item.pickupContactAddress),
        dropoffContactAddress: normalizeContactPoint(item.dropoffContactAddress),
      }));
      if (normalizedItems.length === 0) {
        return {
          items: PREVIEW_NEARBY_TASKS,
          page: 0,
          size: 20,
          totalElements: PREVIEW_NEARBY_TASKS.length,
          totalPages: 1,
        };
      }
      return { ...pageData, items: normalizedItems };
    } catch {
      return {
        items: PREVIEW_NEARBY_TASKS,
        page: 0,
        size: 20,
        totalElements: PREVIEW_NEARBY_TASKS.length,
        totalPages: 1,
      };
    }
  },

  async acceptTask(
    taskId: string,
    input: AcceptDeliveryTaskInput,
    isPreviewFallback?: boolean
  ): Promise<DeliveryTaskAcceptedResult> {
    if (isPreviewFallback) {
      const found =
        PREVIEW_NEARBY_TASKS.find((t) => t.taskId === taskId) ||
        PREVIEW_ACTIVE_DELIVERY_TASK;
      return {
        taskId: found.taskId,
        externalTrackingId: found.orderCodeLabel || found.taskId.slice(0, 12),
        referenceType: found.referenceType,
        referenceId: found.referenceId,
        direction: found.direction,
        provider: found.provider,
        status: "DRIVER_ASSIGNED",
        shippingFeeVnd: found.shippingFeeVnd,
        pickupContactAddress: found.pickupContactAddress,
        dropoffContactAddress: found.dropoffContactAddress,
        updatedAt: new Date().toISOString(),
      };
    }

    const { data } = await httpClient.post<ApiResponse<DeliveryTaskAcceptedResult>>(
      `/api/v1/delivery/tasks/${encodeURIComponent(taskId)}/accept`,
      input
    );
    const res = unwrapApiData(data);
    return {
      ...res,
      pickupContactAddress: normalizeContactPoint(res.pickupContactAddress),
      dropoffContactAddress: normalizeContactPoint(res.dropoffContactAddress),
    };
  },

  async updateTaskStatus(
    taskId: string,
    input: UpdateDeliveryTaskStatusInput,
    isPreviewFallback?: boolean
  ): Promise<DeliveryTaskStatusUpdatedResult> {
    if (isPreviewFallback) {
      return {
        taskId,
        status: input.targetStatus,
        currentStatus: input.targetStatus,
        updatedAt: new Date().toISOString(),
      };
    }

    const { data } = await httpClient.patch<
      ApiResponse<DeliveryTaskStatusUpdatedResult>
    >(`/api/v1/delivery/tasks/${encodeURIComponent(taskId)}/status`, input);
    return unwrapApiData(data);
  },

  async reportLocation(
    taskId: string,
    input: DriverLocationUpdateInput,
    isPreviewFallback?: boolean
  ): Promise<DriverLocationUpdatedResult> {
    if (isPreviewFallback) {
      return {
        taskId,
        status: "OK",
        latitude: input.latitude,
        longitude: input.longitude,
        persistedToDb: true,
        broadcastedAt: new Date().toISOString(),
      };
    }

    const { data } = await httpClient.post<ApiResponse<DriverLocationUpdatedResult>>(
      `/api/v1/delivery/tasks/${encodeURIComponent(taskId)}/location`,
      input
    );
    return unwrapApiData(data);
  },

  async uploadProofPhotoToS3(
    taskId: string,
    file: File
  ): Promise<{ objectKey: string; previewUrl: string }> {
    // TODO(backend-phase): Connect dedicated /api/v1/delivery/tasks/{taskId}/pod/presign once exposed
    let presigned: PresignedImageUpload;
    try {
      const { data } = await httpClient.post<ApiResponse<PresignedImageUpload>>(
        `/api/v1/delivery/tasks/${encodeURIComponent(taskId)}/pod/presign`,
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
      previewUrl: presigned.publicPreviewUrl,
    };
  },
};
