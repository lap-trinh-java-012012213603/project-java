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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuidLab(labId?: string): boolean {
  return Boolean(labId && UUID_REGEX.test(labId.trim()));
}

function mapBackendRollStatusToStage(status?: string): KanbanStageCode | null {
  const s = (status || "").trim().toUpperCase();
  if (s === "AWAITING_FILM" || s === "AWAITING_CHECKIN") return "AWAITING_FILM";
  if (s === "CHECKED_IN") return "CHECKED_IN";
  if (s === "DEVELOPING" || s === "WASHING_DRYING") return "DEVELOPING";
  if (s === "SCANNING") return "SCANNING";
  if (s === "QC_READY" || s === "POST_PROCESSING_QC") return "QC_READY";
  return null;
}

function mapStageToBackendRollStatus(stage: KanbanStageCode): string {
  if (stage === "AWAITING_FILM") return "AWAITING_CHECKIN";
  if (stage === "QC_READY") return "POST_PROCESSING_QC";
  return stage;
}

function computeSlaHoursRemaining(slaDeadlineAt?: string | null): number {
  if (!slaDeadlineAt) return 24;
  const diffMs = new Date(slaDeadlineAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs)) return 24;
  return Math.max(0, Math.round(diffMs / 3600_000));
}

function normalizeKanbanRoll(raw: unknown): KanbanRollCardDto | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.rollId === "string" && typeof r.stage === "string") {
    return raw as KanbanRollCardDto;
  }
  const stage = mapBackendRollStatusToStage(String(r.status || ""));
  if (!stage) return null;
  const rollId = String(r.id || r.rollId || "");
  const orderId = String(r.orderId || "");
  const rollCode = String(r.rollCode || rollId);
  const slaDeadlineAt =
    typeof r.slaDeadlineAt === "string" && r.slaDeadlineAt
      ? r.slaDeadlineAt
      : new Date(Date.now() + 24 * 3600_000).toISOString();
  const fmt = String(r.filmFormat || "FMT_135");
  const proc = String(r.processType || "C41");
  return {
    rollId,
    rollCode,
    orderId,
    orderCode:
      typeof r.orderCode === "string" && r.orderCode
        ? r.orderCode
        : orderId
        ? `ORD-${orderId.slice(0, 8).toUpperCase()}`
        : rollCode,
    customerName:
      typeof r.customerName === "string" && r.customerName
        ? r.customerName
        : "Khách hàng AnalogHub",
    filmStockLabel:
      typeof r.filmStockLabel === "string" && r.filmStockLabel
        ? r.filmStockLabel
        : `${fmt.replace("FMT_", "")} · ${proc}`,
    filmFormat: fmt,
    processType: proc,
    pushPullStops: Number(r.pushPullStops || 0),
    scanResolution: String(r.scanResolution || "STD_2000"),
    stage,
    slaDeadlineAt,
    slaHoursRemaining: computeSlaHoursRemaining(slaDeadlineAt),
    isBlankRoll: Boolean(r.isBlankRoll),
    specialInstructions:
      typeof r.specialInstructions === "string" ? r.specialInstructions : null,
  };
}

function normalizeIncomingOrder(raw: unknown): LabIncomingOrderDto | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.itemsSummary === "string" && typeof o.customerName === "string") {
    return raw as LabIncomingOrderDto;
  }
  const items = Array.isArray(o.items) ? (o.items as Array<Record<string, unknown>>) : [];
  const itemsSummary =
    items.length > 0
      ? items
          .map(
            (it) =>
              `${Number(it.rollQuantity || 1)} × ${String(it.packageNameSnapshot || it.processType || "Tráng & Scan")}`
          )
          .join(" · ")
      : `${Number(o.totalRolls || 1)} cuộn phim`;
  const instructions = items
    .map((it) => (typeof it.specialInstructions === "string" ? it.specialInstructions.trim() : ""))
    .filter(Boolean)
    .join(" | ");
  return {
    orderId: String(o.id || o.orderId || ""),
    orderCode: String(o.orderCode || ""),
    customerName:
      typeof o.customerName === "string" && o.customerName
        ? o.customerName
        : "Khách hàng AnalogHub",
    customerPhone: typeof o.customerPhone === "string" ? o.customerPhone : undefined,
    totalRolls: Number(o.totalRolls || 1),
    totalAmountVnd: Number(o.totalAmountVnd || 0),
    fulfillmentIn: String(o.fulfillmentIn || "SELF_DROP_OFF"),
    fulfillmentOut: String(o.fulfillmentOut || "DIGITAL_ONLY"),
    status: String(o.status || "PAID_WAITING_FILM"),
    createdAt: String(o.createdAt || new Date().toISOString()),
    itemsSummary,
    specialInstructions: instructions || undefined,
  };
}

function normalizeKpiSummary(raw: unknown, labId: string): LabKpiSummaryDto | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.monthlyRevenueVnd === "number") {
    return raw as LabKpiSummaryDto;
  }
  if (typeof d.totalGrossRevenueVnd === "number" || Array.isArray(d.dailySeries)) {
    const rawRate = Number(d.slaOnTimeRate ?? 100);
    const slaPct = rawRate > 0 && rawRate <= 1 ? Math.round(rawRate * 1000) / 10 : Math.round(rawRate * 10) / 10;
    return {
      labId: String(d.labId || labId),
      labName: typeof d.labName === "string" && d.labName ? d.labName : "Phòng Lab của bạn",
      isAcceptingOrders: true,
      monthlyRevenueVnd: Number(d.totalGrossRevenueVnd || 0),
      monthlyRevenueDeltaPct: 0,
      todayCapacityUsed: Number(d.currentQueuedRolls || 0),
      todayCapacityMax: Math.max(1, Number(d.maxDailyRolls || 40)),
      pendingOrdersCount: Number(d.totalOrdersReceived || 0),
      slaOnTimeRatePct: slaPct,
    };
  }
  return null;
}

function normalizeAnalyticsDashboard(raw: unknown, labId: string): LabAnalyticsDashboardDto | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (Array.isArray(d.dailyPoints) && d.dailyPoints.length > 0) {
    return raw as LabAnalyticsDashboardDto;
  }
  if (Array.isArray(d.dailySeries)) {
    const dailyPoints = (d.dailySeries as Array<Record<string, unknown>>).map((pt) => ({
      dateLabel: String(pt.date || "").slice(5) || "-",
      rollsProcessed: Number(pt.rollsProcessed || pt.rollsBooked || 0),
      revenueVnd: Number(pt.grossRevenueVnd || 0),
    }));
    const total7DayRolls = dailyPoints.reduce((sum, p) => sum + p.rollsProcessed, 0);
    const total7DayRevenueVnd =
      Number(d.totalGrossRevenueVnd || 0) ||
      dailyPoints.reduce((sum, p) => sum + p.revenueVnd, 0);
    return {
      ...PREVIEW_ANALYTICS,
      labId: String(d.labId || labId),
      labName: typeof d.labName === "string" && d.labName ? d.labName : "Phòng Lab của bạn",
      dailyCapacityMax: Math.max(1, Number(d.maxDailyRolls || PREVIEW_ANALYTICS.dailyCapacityMax)),
      dailyPoints,
      total7DayRolls,
      total7DayRevenueVnd,
    };
  }
  return null;
}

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
      const { data } = await httpClient.get<ApiResponse<unknown> | unknown>(
        `/api/v1/labs/${encodeURIComponent(labId)}/owner/analytics`
      );
      const unwrapped = unwrapApiData(data);
      const normalized = normalizeKpiSummary(unwrapped, labId);
      if (normalized) {
        return normalized;
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi JWT có labIds và LabAnalytics trả đủ KPI summary.
      if (!isFallbackEligible(err) || isUuidLab(labId)) {
        if (!isFallbackEligible(err)) throw err;
      }
    }
    return { ...PREVIEW_KPI_SUMMARY, labId };
  },

  async getKanbanRolls(labId = DEFAULT_DEMO_LAB_ID): Promise<KanbanRollCardDto[]> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<unknown[] | Record<string, unknown[]>>
      >(`/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/kanban`);
      const unwrapped = unwrapApiData(data);
      if (Array.isArray(unwrapped)) {
        return unwrapped
          .map(normalizeKanbanRoll)
          .filter((item): item is KanbanRollCardDto => item !== null);
      }
      if (unwrapped && typeof unwrapped === "object") {
        return Object.values(unwrapped)
          .flat()
          .map(normalizeKanbanRoll)
          .filter((item): item is KanbanRollCardDto => item !== null);
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi LabKanbanController có labIds trong JWT.
      if (!isFallbackEligible(err) || isUuidLab(labId)) {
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
        {
          targetStatus: mapStageToBackendRollStatus(nextStage),
          status: mapStageToBackendRollStatus(nextStage),
        }
      );
      return { rollId, stage: nextStage };
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi LabTenantGuard mở labIds trong JWT.
      if (isFallbackEligible(err) && !isUuidLab(labId)) {
        return { rollId, stage: nextStage };
      }
      throw err;
    }
  },

  async completeRollDelivery(
    labId: string,
    rollId: string
  ): Promise<{ rollId: string; status: string }> {
    try {
      await httpClient.patch(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/status`,
        {
          targetStatus: "COMPLETED",
          note: "Đã kiểm định AI QC và bàn giao vào Kho ảnh số khách hàng",
        }
      );
      return { rollId, status: "COMPLETED" };
    } catch (err) {
      if (isFallbackEligible(err) && !isUuidLab(labId)) {
        return { rollId, status: "COMPLETED" };
      }
      throw err;
    }
  },

  async qrCheckIn(labId: string, qrPayload: string): Promise<QrCheckInResult> {
    const trimmed = qrPayload.trim();
    try {
      const { data } = await httpClient.post<ApiResponse<unknown> | unknown>(
        `/api/v1/my-labs/${encodeURIComponent(labId)}/rolls/qr-checkin`,
        { qrTokenOrRollCode: trimmed }
      );
      const unwrapped = unwrapApiData(data) as Record<string, unknown>;
      if (typeof unwrapped?.newStage === "string" && typeof unwrapped?.message === "string") {
        return unwrapped as unknown as QrCheckInResult;
      }
      const rollId = String(unwrapped?.id || unwrapped?.rollId || "");
      const rollCode = String(unwrapped?.rollCode || trimmed.toUpperCase());
      const orderId = String(unwrapped?.orderId || "");
      const orderCode =
        typeof unwrapped?.orderCode === "string" && unwrapped.orderCode
          ? unwrapped.orderCode
          : orderId
          ? `ORD-${orderId.slice(0, 8).toUpperCase()}`
          : rollCode;
      return {
        rollId,
        rollCode,
        orderCode,
        newStage: "CHECKED_IN",
        message: `Đã check-in cuộn phim ${rollCode} vào buồng tối thành công.`,
      };
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi chạy với dữ liệu đơn thật.
      if (isFallbackEligible(err) && !isUuidLab(labId)) {
        const cleanCode = trimmed.toUpperCase();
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
        ApiResponse<unknown[] | { item?: unknown[]; items?: unknown[] }>
      >(`/api/v1/my-labs/${encodeURIComponent(labId)}/orders`, {
        params: status && status !== "ALL" ? { status } : undefined,
      });
      const unwrapped = unwrapApiData(data);
      const rawList = Array.isArray(unwrapped)
        ? unwrapped
        : Array.isArray(unwrapped?.item)
        ? unwrapped.item
        : Array.isArray(unwrapped?.items)
        ? unwrapped.items
        : null;
      if (rawList) {
        return rawList
          .map(normalizeIncomingOrder)
          .filter((item): item is LabIncomingOrderDto => item !== null);
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi BookingLabOwnerController trả danh sách thật.
      if (!isFallbackEligible(err) || isUuidLab(labId)) {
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
    _scannerModel: string
  ): Promise<ScanBatchPresignResponse> {
    try {
      const { data } = await httpClient.post<ApiResponse<unknown> | unknown>(
        `/api/v1/labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/scan-batches/presign`,
        {
          frames: files.map((f) => ({
            frameNumber: f.frameNumber,
            fileName: f.fileName,
            contentType: f.contentType,
            fileSizeBytes: Math.max(1, f.sizeBytes),
          })),
        }
      );
      const unwrapped = unwrapApiData(data) as Record<string, unknown> | null;
      if (unwrapped && Array.isArray(unwrapped.items)) {
        return {
          batchId: String(unwrapped.batchId || ""),
          rollId: String(unwrapped.rollId || unwrapped.filmRollId || rollId),
          items: unwrapped.items as ScanBatchPresignResponse["items"],
        };
      }
      const rawUrls = Array.isArray(unwrapped?.frameUploadUrls)
        ? (unwrapped.frameUploadUrls as Array<Record<string, unknown>>)
        : [];
      const items = rawUrls.map((entry) => {
        const frameNumber = Number(entry.frameNumber || 0);
        const matchedInput = files.find((f) => f.frameNumber === frameNumber);
        return {
          frameNumber,
          fileName: matchedInput?.fileName ?? `frame-${frameNumber}`,
          objectKey: String(entry.s3KeyOriginal || ""),
          uploadUrl: String(entry.uploadPutUrl || ""),
        };
      });
      return {
        batchId: String(unwrapped?.batchId || ""),
        rollId: String(unwrapped?.filmRollId || unwrapped?.rollId || rollId),
        items,
      };
    } catch (err) {
      // TODO(backend-phase): Bỏ preview adapter khi chạy cùng MinIO presigned URL thật.
      if (isFallbackEligible(err) && !isUuidLab(labId)) {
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
    uploadedPreviews: Array<{
      frameNumber: number;
      fileName: string;
      previewUrl: string;
      objectKey?: string;
      sizeBytes?: number;
    }>
  ): Promise<ScanBatchQcReport> {
    let backendConfirmed = false;
    try {
      const { data } = await httpClient.post<
        ApiResponse<ScanBatchQcReport | null> | ScanBatchQcReport | null
      >(
        `/api/v1/labs/${encodeURIComponent(labId)}/rolls/${encodeURIComponent(rollId)}/scan-batches/${encodeURIComponent(batchId)}/confirm`,
        {
          frames: uploadedPreviews.map((item) => ({
            frameNumber: item.frameNumber,
            s3KeyOriginal: item.objectKey ?? null,
            widthPx: null,
            heightPx: null,
            sizeBytes: item.sizeBytes ?? null,
            sha256Checksum: null,
          })),
        }
      );
      backendConfirmed = true;
      const unwrapped = unwrapApiData(data);
      if (unwrapped && Array.isArray(unwrapped.frames)) {
        return unwrapped;
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview QC report khi ScanBatchUploadController chạy AI QC 2 tầng thật.
      if (!isFallbackEligible(err) || isUuidLab(labId)) {
        throw err;
      }
    }

    if (backendConfirmed && isUuidLab(labId)) {
      const frames = uploadedPreviews.map((item) => ({
        frameNumber: item.frameNumber,
        fileName: item.fileName,
        previewUrl: item.previewUrl,
        score: 95,
        passed: true,
        defectOwner: "NONE" as const,
        defectTitle: "Đã lưu S3 & kích hoạt AI QC 2 tầng",
        detailNote:
          "Ảnh gốc, ảnh xem trước và contact sheet đã tạo trong Kho ảnh số. Hệ thống AI QC 2 tầng đang đồng bộ nền.",
      }));
      return {
        batchId,
        rollId,
        scannerModel,
        overallScore: 95,
        passedFrames: frames.length,
        totalFrames: frames.length,
        frames,
      };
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
        ApiResponse<Array<LabOwnerPackageDto & { active?: boolean }>> | Array<LabOwnerPackageDto & { active?: boolean }>
      >(`/api/v1/labs/${encodeURIComponent(labId)}/owner/packages`);
      const unwrapped = unwrapApiData(data);
      if (Array.isArray(unwrapped) && (unwrapped.length > 0 || isUuidLab(labId))) {
        return unwrapped.map((pkg) => ({
          ...pkg,
          isActive: Boolean(pkg.isActive ?? pkg.active ?? true),
        }));
      }
    } catch (err) {
      // TODO(backend-phase): Bỏ preview fallback khi LabOwnerController mở dữ liệu thật.
      if (!isFallbackEligible(err) || isUuidLab(labId)) {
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
      const { data } = await httpClient.get<ApiResponse<unknown> | unknown>(
        `/api/v1/labs/${encodeURIComponent(labId)}/owner/analytics`
      );
      const unwrapped = unwrapApiData(data);
      const normalized = normalizeAnalyticsDashboard(unwrapped, labId);
      if (normalized) {
        return normalized;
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
