import axios from "axios";
import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import type {
  BlankRollReportInput,
  BlankRollReportResult,
  KanbanRollCardDto,
  KanbanStageCode,
  LabAnalyticsDashboardDto,
  LabIncomingOrderDto,
  LabKpiSummaryDto,
  LabOwnerPackageDto,
  QrCheckInResult,
  SaveLabPackageInput,
  ScanBatchPresignFileInput,
  ScanBatchPresignResponse,
  ScanBatchQcReport,
} from "../types";

export const DEFAULT_DEMO_LAB_ID = "saigon-analog-lab";

function isFallbackEligible(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const st = err.response?.status;
  return !st || st === 401 || st === 403 || st === 404 || st === 405 || st === 501;
}

export const PREVIEW_KPI_SUMMARY: LabKpiSummaryDto = {
  labId: DEFAULT_DEMO_LAB_ID,
  labName: "Saigon Analog Lab",
  isAcceptingOrders: true,
  monthlyRevenueVnd: 48_650_000,
  monthlyRevenueDeltaPct: 14.2,
  todayCapacityUsed: 27,
  todayCapacityMax: 40,
  pendingOrdersCount: 4,
  slaOnTimeRatePct: 96.4,
};

export const PREVIEW_KANBAN_ROLLS: KanbanRollCardDto[] = [
  {
    rollId: "roll-101",
    rollCode: "RL-2612-011",
    orderId: "ord-101",
    orderCode: "LAB-20261210-011",
    customerName: "Nguyễn Minh Anh",
    filmStockLabel: "Kodak Portra 400",
    filmFormat: "FMT_135",
    processType: "C41",
    pushPullStops: 1,
    scanResolution: "PRO_TIFF",
    stage: "AWAITING_FILM",
    slaDeadlineAt: new Date(Date.now() + 18 * 3600_000).toISOString(),
    slaHoursRemaining: 18,
    specialInstructions: "Giữ vỏ cuộn phim & cắt 6 khung/dải",
  },
  {
    rollId: "roll-102",
    rollCode: "RL-2612-012",
    orderId: "ord-102",
    orderCode: "LAB-20261210-012",
    customerName: "Trần Quốc Bảo",
    filmStockLabel: "Kodak Vision3 500T",
    filmFormat: "FMT_135",
    processType: "ECN2",
    pushPullStops: 0,
    scanResolution: "PRO_TIFF",
    stage: "CHECKED_IN",
    slaDeadlineAt: new Date(Date.now() + 11 * 3600_000).toISOString(),
    slaHoursRemaining: 11,
  },
  {
    rollId: "roll-103",
    rollCode: "RL-2612-009",
    orderId: "ord-103",
    orderCode: "LAB-20261209-009",
    customerName: "Lê Thảo Vy",
    filmStockLabel: "Ilford HP5 Plus 400",
    filmFormat: "FMT_120",
    processType: "BW",
    pushPullStops: 2,
    scanResolution: "STD_JPEG",
    stage: "DEVELOPING",
    slaDeadlineAt: new Date(Date.now() + 5 * 3600_000).toISOString(),
    slaHoursRemaining: 5,
    specialInstructions: "Đẩy +2 stop chụp đêm phố đi bộ",
  },
  {
    rollId: "roll-104",
    rollCode: "RL-2612-007",
    orderId: "ord-104",
    orderCode: "LAB-20261209-007",
    customerName: "Phạm Gia Huy",
    filmStockLabel: "Kodak Gold 200",
    filmFormat: "FMT_135",
    processType: "C41",
    pushPullStops: 0,
    scanResolution: "STD_JPEG",
    stage: "SCANNING",
    slaDeadlineAt: new Date(Date.now() + 3 * 3600_000).toISOString(),
    slaHoursRemaining: 3,
    specialInstructions: "[In ảnh: 10×15 cm · Matte (Mờ)]",
  },
  {
    rollId: "roll-105",
    rollCode: "RL-2612-004",
    orderId: "ord-105",
    orderCode: "LAB-20261208-004",
    customerName: "Đặng Thu Hà",
    filmStockLabel: "Fujifilm C200",
    filmFormat: "FMT_135",
    processType: "C41",
    pushPullStops: 0,
    scanResolution: "STD_JPEG",
    stage: "QC_READY",
    slaDeadlineAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
    slaHoursRemaining: 8,
  },
];

export const PREVIEW_INCOMING_ORDERS: LabIncomingOrderDto[] = [
  {
    orderId: "ord-201",
    orderCode: "LAB-20261211-021",
    customerName: "Nguyễn Minh Anh",
    customerPhone: "0901234567",
    totalRolls: 3,
    totalAmountVnd: 295000,
    fulfillmentIn: "PICKUP_DELIVERY",
    fulfillmentOut: "RETURN_DELIVERY_NEGATIVE",
    status: "PAID_WAITING_FILM",
    createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
    itemsSummary: "2 × Tráng & Scan 35mm C-41 · 1 × ECN-2 Pro TIFF",
    specialInstructions: "Tài xế lấy phim buổi chiều sau 14h",
  },
  {
    orderId: "ord-202",
    orderCode: "LAB-20261211-019",
    customerName: "Võ Hoàng Phúc",
    customerPhone: "0938112233",
    totalRolls: 2,
    totalAmountVnd: 190000,
    fulfillmentIn: "SELF_DROP_OFF",
    fulfillmentOut: "DIGITAL_ONLY",
    status: "PAID_WAITING_FILM",
    createdAt: new Date(Date.now() - 95 * 60_000).toISOString(),
    itemsSummary: "2 × Tráng & Scan 35mm Đen trắng thủ công",
  },
  {
    orderId: "ord-203",
    orderCode: "LAB-20261210-014",
    customerName: "Lê Thảo Vy",
    customerPhone: "0988776655",
    totalRolls: 1,
    totalAmountVnd: 110000,
    fulfillmentIn: "SELF_DROP_OFF",
    fulfillmentOut: "SELF_PICKUP_NEGATIVE",
    status: "IN_LAB_PROCESSING",
    createdAt: new Date(Date.now() - 14 * 3600_000).toISOString(),
    itemsSummary: "1 × Khổ trung 120 · Ilford HP5 Plus 400",
  },
];

export const PREVIEW_LAB_PACKAGES: LabOwnerPackageDto[] = [
  {
    id: "pkg-c41-std",
    categoryCode: "DEV_AND_SCAN",
    name: "Tráng & Scan 35mm C-41 Tiêu chuẩn (Noritsu)",
    filmFormat: "FMT_135",
    processType: "C41",
    scanResolution: "STD_JPEG",
    unitPriceVnd: 75000,
    estimatedHours: 16,
    isActive: true,
  },
  {
    id: "pkg-ecn2-pro",
    categoryCode: "DEV_AND_SCAN",
    name: "Tráng & Scan 35mm ECN-2 Điện ảnh (Pro TIFF)",
    filmFormat: "FMT_135",
    processType: "ECN2",
    scanResolution: "PRO_TIFF",
    unitPriceVnd: 115000,
    estimatedHours: 24,
    isActive: true,
  },
  {
    id: "pkg-bw-120",
    categoryCode: "DEV_ONLY",
    name: "Tráng thủ công Đen trắng khổ trung 120",
    filmFormat: "FMT_120",
    processType: "BW",
    scanResolution: "NO_SCAN",
    unitPriceVnd: 65000,
    estimatedHours: 24,
    isActive: true,
  },
  {
    id: "pkg-print-10x15",
    categoryCode: "PRINTING",
    name: "In ảnh giấy 10×15 cm (Trọn cuộn · Matte / Glossy)",
    filmFormat: "FMT_135",
    processType: "PRINTING",
    scanResolution: "PRINT_10X15",
    unitPriceVnd: 45000,
    estimatedHours: 24,
    isActive: true,
  },
  {
    id: "pkg-print-13x18",
    categoryCode: "PRINTING",
    name: "In ảnh giấy 13×18 cm (Trọn cuộn · Matte / Glossy)",
    filmFormat: "FMT_135",
    processType: "PRINTING",
    scanResolution: "PRINT_13X18",
    unitPriceVnd: 65000,
    estimatedHours: 36,
    isActive: true,
  },
];

export const PREVIEW_ANALYTICS: LabAnalyticsDashboardDto = {
  labId: DEFAULT_DEMO_LAB_ID,
  labName: "Saigon Analog Lab",
  bio: "Phòng tối thủ công chuyên tráng C-41, ECN-2, đen trắng và scan chuẩn màu Noritsu HS-1800 / Fuji Frontier SP-3000.",
  phone: "028 3824 5678",
  fullAddress: "42 Trần Cao Vân, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh",
  operatingHoursSummary: "Thứ 2 – Chủ nhật · 09:00 – 20:00",
  dailyCapacityMax: 40,
  dailyPoints: [
    { dateLabel: "T2", rollsProcessed: 22, revenueVnd: 2_350_000 },
    { dateLabel: "T3", rollsProcessed: 28, revenueVnd: 3_120_000 },
    { dateLabel: "T4", rollsProcessed: 25, revenueVnd: 2_780_000 },
    { dateLabel: "T5", rollsProcessed: 31, revenueVnd: 3_640_000 },
    { dateLabel: "T6", rollsProcessed: 36, revenueVnd: 4_290_000 },
    { dateLabel: "T7", rollsProcessed: 39, revenueVnd: 4_850_000 },
    { dateLabel: "CN", rollsProcessed: 27, revenueVnd: 3_420_000 },
  ],
  total7DayRolls: 208,
  total7DayRevenueVnd: 24_450_000,
  walletAvailableVnd: 18_420_000,
  walletPendingEscrowVnd: 6_180_000,
};

export const labWorkflowApi = {
  async getKpiSummary(labId = DEFAULT_DEMO_LAB_ID): Promise<LabKpiSummaryDto> {
    try {
      const { data } = await httpClient.get<ApiResponse<LabKpiSummaryDto> | LabKpiSummaryDto>(
        `/api/v1/labs/${encodeURIComponent(labId)}/owner/analytics`
      );
      const unwrapped = unwrapApiData(data);
      if (unwrapped && typeof unwrapped.monthlyRevenueVnd === "number") {
        return unwrapped;
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi JWT có labIds và LabAnalytics trả đủ KPI summary.
      if (!isFallbackEligible(err)) {
        throw err;
      }
    }
    return { ...PREVIEW_KPI_SUMMARY, labId };
  },

  async getKanbanRolls(labId = DEFAULT_DEMO_LAB_ID): Promise<KanbanRollCardDto[]> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<KanbanRollCardDto[] | Record<string, KanbanRollCardDto[]>>
      >(`/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/kanban`);
      const unwrapped = unwrapApiData(data);
      if (Array.isArray(unwrapped)) {
        return unwrapped;
      }
      if (unwrapped && typeof unwrapped === "object") {
        return Object.values(unwrapped).flat();
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi LabKanbanController có labIds trong JWT.
      if (!isFallbackEligible(err)) {
        throw err;
      }
    }
    return PREVIEW_KANBAN_ROLLS;
  },

  async updateRollStage(
    labId: string,
    rollId: string,
    nextStage: KanbanStageCode
  ): Promise<{ rollId: string; stage: KanbanStageCode }> {
    try {
      await httpClient.patch(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/status`,
        { status: nextStage, targetStatus: nextStage }
      );
      return { rollId, stage: nextStage };
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi LabTenantGuard mở labIds trong JWT.
      if (isFallbackEligible(err)) {
        return { rollId, stage: nextStage };
      }
      throw err;
    }
  },

  async qrCheckIn(labId: string, qrPayload: string): Promise<QrCheckInResult> {
    try {
      const { data } = await httpClient.post<ApiResponse<QrCheckInResult> | QrCheckInResult>(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/qr-checkin`,
        { qrCode: qrPayload.trim(), rollCode: qrPayload.trim() }
      );
      return unwrapApiData(data);
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi chạy với dữ liệu đơn thật.
      if (isFallbackEligible(err)) {
        const cleanCode = qrPayload.trim().toUpperCase();
        return {
          rollId: `roll-qr-${Date.now()}`,
          rollCode: cleanCode,
          orderCode: cleanCode.startsWith("LAB-") ? cleanCode : `LAB-${cleanCode}`,
          newStage: "CHECKED_IN",
          message: `Đã check-in cuộn phim ${cleanCode} vào buồng tối thành công.`,
        };
      }
      throw err;
    }
  },

  async reportBlankRoll(
    labId: string,
    rollId: string,
    input: BlankRollReportInput
  ): Promise<BlankRollReportResult> {
    try {
      const { data } = await httpClient.post<
        ApiResponse<BlankRollReportResult> | BlankRollReportResult
      >(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/blank-roll`,
        input
      );
      return unwrapApiData(data);
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi chạy với dữ liệu cuộn phim thật.
      if (isFallbackEligible(err)) {
        return {
          rollId,
          refundedScanFeeVnd: 45000,
          status: "BLANK_ROLL_REFUNDED",
          message: "Đã xác nhận cuộn phim trắng và hoàn 100% phí scan về Ví AnalogHub của khách.",
        };
      }
      throw err;
    }
  },

  async getIncomingOrders(
    labId = DEFAULT_DEMO_LAB_ID,
    status?: string
  ): Promise<LabIncomingOrderDto[]> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<LabIncomingOrderDto[] | { items?: LabIncomingOrderDto[] }>
      >(`/api/v1/my-labs/${encodeURIComponent(labId)}/orders`, {
        params: status && status !== "ALL" ? { status } : undefined,
      });
      const unwrapped = unwrapApiData(data);
      if (Array.isArray(unwrapped)) return unwrapped;
      if (Array.isArray(unwrapped?.items)) return unwrapped.items;
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi BookingLabOwnerController trả danh sách thật.
      if (!isFallbackEligible(err)) {
        throw err;
      }
    }
    if (status && status !== "ALL") {
      return PREVIEW_INCOMING_ORDERS.filter((o) => o.status === status);
    }
    return PREVIEW_INCOMING_ORDERS;
  },

  async confirmOrder(labId: string, orderId: string): Promise<{ orderId: string; status: string }> {
    try {
      await httpClient.post(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/orders/${encodeURIComponent(orderId)}/confirm`
      );
      return { orderId, status: "IN_LAB_PROCESSING" };
    } catch (err) {
      if (isFallbackEligible(err)) {
        return { orderId, status: "IN_LAB_PROCESSING" };
      }
      throw err;
    }
  },

  async rejectOrder(
    labId: string,
    orderId: string,
    reason: string
  ): Promise<{ orderId: string; status: string }> {
    try {
      await httpClient.post(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/orders/${encodeURIComponent(orderId)}/reject`,
        { reason }
      );
      return { orderId, status: "REJECTED" };
    } catch (err) {
      if (isFallbackEligible(err)) {
        return { orderId, status: "REJECTED" };
      }
      throw err;
    }
  },

  async presignScanBatch(
    labId: string,
    rollId: string,
    files: ScanBatchPresignFileInput[],
    scannerModel: string
  ): Promise<ScanBatchPresignResponse> {
    try {
      const { data } = await httpClient.post<
        ApiResponse<ScanBatchPresignResponse> | ScanBatchPresignResponse
      >(
        `/api/v1/labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/scan-batches/presign`,
        { scannerModel, files }
      );
      return unwrapApiData(data);
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi chạy cùng MinIO presigned URL thật.
      if (isFallbackEligible(err)) {
        return {
          batchId: `batch-preview-${Date.now()}`,
          rollId,
          items: files.map((f) => ({
            frameNumber: f.frameNumber,
            fileName: f.fileName,
            objectKey: `labs/${labId}/rolls/${rollId}/${f.fileName}`,
            uploadUrl: "",
          })),
        };
      }
      throw err;
    }
  },

  async confirmScanBatch(
    labId: string,
    rollId: string,
    batchId: string,
    scannerModel: string,
    uploadedPreviews: Array<{ frameNumber: number; fileName: string; previewUrl: string }>
  ): Promise<ScanBatchQcReport> {
    try {
      const { data } = await httpClient.post<
        ApiResponse<ScanBatchQcReport> | ScanBatchQcReport
      >(
        `/api/v1/labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/scan-batches/${encodeURIComponent(batchId)}/confirm`,
        { scannerModel }
      );
      const unwrapped = unwrapApiData(data);
      if (unwrapped && Array.isArray(unwrapped.frames)) {
        return unwrapped;
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview QC report khi ScanBatchUploadController chạy AI QC 2 tầng thật.
      if (!isFallbackEligible(err)) {
        throw err;
      }
    }

    const total = Math.max(1, uploadedPreviews.length);
    const frames = uploadedPreviews.map((item, idx) => {
      if (idx === 1 && total >= 2) {
        return {
          frameNumber: item.frameNumber,
          fileName: item.fileName,
          previewUrl: item.previewUrl,
          score: 62,
          passed: false,
          defectOwner: "LAB_SCANNER" as const,
          defectTitle: "Lỗi Scanner Lab — Sọc bụi nhẹ dọc khung",
          detailNote:
            "Phát hiện vệt bụi cảm biến dọc mép phải từ máy quét. Khuyến nghị vệ sinh khe giữ phim và scan lại khung này.",
        };
      }
      if (idx === 2 && total >= 3) {
        return {
          frameNumber: item.frameNumber,
          fileName: item.fileName,
          previewUrl: item.previewUrl,
          score: 79,
          passed: true,
          defectOwner: "USER_CAMERA" as const,
          defectTitle: "Lỗi người chụp — Thiếu sáng vùng tối (-1.5 EV)",
          detailNote:
            "Phim âm bản mỏng do đo sáng thiếu từ máy ảnh khách hàng; hệ thống scan đã kéo chi tiết ở mức an toàn.",
        };
      }
      return {
        frameNumber: item.frameNumber,
        fileName: item.fileName,
        previewUrl: item.previewUrl,
        score: 95,
        passed: true,
        defectOwner: "NONE" as const,
        defectTitle: "Đạt chuẩn AI QC",
        detailNote: "Độ nét tốt, cân bằng màu ổn định, không phát hiện sọc scanner.",
      };
    });

    const passedFrames = frames.filter((f) => f.passed).length;
    const avgScore = Math.round(
      frames.reduce((sum, f) => sum + f.score, 0) / Math.max(1, frames.length)
    );

    return {
      batchId,
      rollId,
      scannerModel,
      overallScore: avgScore,
      passedFrames,
      totalFrames: frames.length,
      frames,
    };
  },

  async getOwnerPackages(labId = DEFAULT_DEMO_LAB_ID): Promise<LabOwnerPackageDto[]> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<LabOwnerPackageDto[]> | LabOwnerPackageDto[]
      >(`/api/v1/labs/${encodeURIComponent(labId)}/owner/packages`);
      const unwrapped = unwrapApiData(data);
      if (Array.isArray(unwrapped) && unwrapped.length > 0) {
        return unwrapped;
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview fallback khi LabOwnerController mở dữ liệu thật.
      if (!isFallbackEligible(err)) {
        throw err;
      }
    }
    return PREVIEW_LAB_PACKAGES;
  },

  async createOwnerPackage(
    labId: string,
    payload: SaveLabPackageInput
  ): Promise<LabOwnerPackageDto> {
    try {
      const { data } = await httpClient.post<
        ApiResponse<LabOwnerPackageDto> | LabOwnerPackageDto
      >(`/api/v1/labs/${encodeURIComponent(labId)}/owner/packages`, payload);
      return unwrapApiData(data);
    } catch (err) {
      if (isFallbackEligible(err)) {
        return {
          id: `pkg-local-${Date.now()}`,
          ...payload,
          isActive: true,
        };
      }
      throw err;
    }
  },

  async togglePackageStatus(
    labId: string,
    packageId: string,
    isActive: boolean
  ): Promise<{ id: string; isActive: boolean }> {
    try {
      await httpClient.patch(
        `/api/v1/labs/${encodeURIComponent(labId)}/owner/packages/${encodeURIComponent(packageId)}/status`,
        { isActive, active: isActive }
      );
      return { id: packageId, isActive };
    } catch (err) {
      if (isFallbackEligible(err)) {
        return { id: packageId, isActive };
      }
      throw err;
    }
  },

  async updateDailyCapacity(
    labId: string,
    dailyCapacityMax: number,
    isAcceptingOrders = true
  ): Promise<{ dailyCapacityMax: number; isAcceptingOrders: boolean }> {
    try {
      await httpClient.put(`/api/v1/labs/${encodeURIComponent(labId)}/owner/capacity-rules`, {
        dailyCapacityRolls: dailyCapacityMax,
        isAcceptingOrders,
      });
      return { dailyCapacityMax, isAcceptingOrders };
    } catch (err) {
      if (isFallbackEligible(err)) {
        return { dailyCapacityMax, isAcceptingOrders };
      }
      throw err;
    }
  },

  async getAnalyticsDashboard(labId = DEFAULT_DEMO_LAB_ID): Promise<LabAnalyticsDashboardDto> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<LabAnalyticsDashboardDto> | LabAnalyticsDashboardDto
      >(`/api/v1/labs/${encodeURIComponent(labId)}/owner/analytics`);
      const unwrapped = unwrapApiData(data);
      if (unwrapped && Array.isArray(unwrapped.dailyPoints) && unwrapped.dailyPoints.length > 0) {
        return unwrapped;
      }
    } catch (err) {
      if (!isFallbackEligible(err)) {
        throw err;
      }
    }
    return { ...PREVIEW_ANALYTICS, labId };
  },

  async updateLabProfile(
    labId: string,
    payload: {
      name: string;
      bio: string;
      phone: string;
      fullAddress: string;
      operatingHoursSummary: string;
    }
  ): Promise<typeof payload> {
    try {
      await httpClient.put(`/api/v1/labs/${encodeURIComponent(labId)}/owner/profile`, payload);
      return payload;
    } catch (err) {
      if (isFallbackEligible(err)) {
        return payload;
      }
      throw err;
    }
  },
};
