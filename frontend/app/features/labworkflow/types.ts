export type KanbanStageCode =
  | "AWAITING_FILM"
  | "CHECKED_IN"
  | "DEVELOPING"
  | "SCANNING"
  | "QC_READY";

export interface KanbanStageColumnMeta {
  code: KanbanStageCode;
  label: string;
  shortLabel: string;
  accentClass: string;
}

export const KANBAN_STAGES: KanbanStageColumnMeta[] = [
  {
    code: "AWAITING_FILM",
    label: "Chờ nhận phim",
    shortLabel: "Chờ nhận",
    accentClass: "bg-pill text-ink-secondary border-border",
  },
  {
    code: "CHECKED_IN",
    label: "Đã Check-in",
    shortLabel: "Check-in",
    accentClass: "bg-amber-bg text-amber-text border-amber-text/20",
  },
  {
    code: "DEVELOPING",
    label: "Đang tráng hóa chất",
    shortLabel: "Đang tráng",
    accentClass: "bg-terracotta-subtle text-terracotta-cta border-terracotta/25",
  },
  {
    code: "SCANNING",
    label: "Đang Scan",
    shortLabel: "Đang Scan",
    accentClass: "bg-terracotta-subtle/80 text-terracotta-cta border-terracotta/30",
  },
  {
    code: "QC_READY",
    label: "QC & Sẵn sàng trả ảnh",
    shortLabel: "QC & Trả ảnh",
    accentClass: "bg-sage-bg text-sage-text border-sage-text/20",
  },
];

export interface KanbanRollCardDto {
  rollId: string;
  rollCode: string;
  orderId: string;
  orderCode: string;
  customerName: string;
  filmStockLabel: string;
  filmFormat: string;
  processType: string;
  pushPullStops: number;
  scanResolution: string;
  stage: KanbanStageCode;
  slaDeadlineAt: string;
  slaHoursRemaining: number;
  isBlankRoll?: boolean;
  specialInstructions?: string | null;
}

export interface LabKpiSummaryDto {
  labId: string;
  labName: string;
  isAcceptingOrders: boolean;
  monthlyRevenueVnd: number;
  monthlyRevenueDeltaPct: number;
  todayCapacityUsed: number;
  todayCapacityMax: number;
  pendingOrdersCount: number;
  slaOnTimeRatePct: number;
}

export type LabIncomingOrderStatus =
  | "PAID_WAITING_FILM"
  | "CONFIRMED"
  | "IN_LAB_PROCESSING"
  | "COMPLETED"
  | "REJECTED";

export interface LabIncomingOrderDto {
  orderId: string;
  orderCode: string;
  customerName: string;
  customerPhone?: string;
  totalRolls: number;
  totalAmountVnd: number;
  fulfillmentIn: string;
  fulfillmentOut: string;
  status: LabIncomingOrderStatus | string;
  createdAt: string;
  itemsSummary: string;
  specialInstructions?: string | null;
}

export interface BlankRollReportInput {
  reasonCode: string;
  technicianNote: string;
}

export interface BlankRollReportResult {
  rollId: string;
  refundedScanFeeVnd: number;
  status: string;
  message: string;
}

export interface QrCheckInResult {
  rollId: string;
  rollCode: string;
  orderCode: string;
  newStage: KanbanStageCode;
  message: string;
}

export interface ScanBatchPresignFileInput {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  frameNumber: number;
}

export interface ScanBatchPresignItem {
  frameNumber: number;
  fileName: string;
  objectKey: string;
  uploadUrl: string;
}

export interface ScanBatchPresignResponse {
  batchId: string;
  rollId: string;
  items: ScanBatchPresignItem[];
}

export type QcDefectOwner = "LAB_SCANNER" | "USER_CAMERA" | "NONE";

export interface ScanQcFrameResult {
  frameNumber: number;
  fileName: string;
  previewUrl: string;
  score: number;
  passed: boolean;
  defectOwner: QcDefectOwner;
  defectTitle: string;
  detailNote: string;
}

export interface ScanBatchQcReport {
  batchId: string;
  rollId: string;
  scannerModel: string;
  overallScore: number;
  passedFrames: number;
  totalFrames: number;
  frames: ScanQcFrameResult[];
}

export interface LabOwnerPackageDto {
  id: string;
  categoryCode: "DEV_ONLY" | "DEV_AND_SCAN" | "PRINTING" | string;
  name: string;
  filmFormat: string;
  processType: string;
  scanResolution: string;
  unitPriceVnd: number;
  estimatedHours: number;
  isActive: boolean;
}

export interface SaveLabPackageInput {
  categoryCode: "DEV_ONLY" | "DEV_AND_SCAN" | "PRINTING";
  name: string;
  filmFormat: string;
  processType: string;
  scanResolution: string;
  unitPriceVnd: number;
  estimatedHours: number;
}

export interface LabDailyRevenuePoint {
  dateLabel: string;
  rollsProcessed: number;
  revenueVnd: number;
}

export interface LabAnalyticsDashboardDto {
  labId: string;
  labName: string;
  bio: string;
  phone: string;
  fullAddress: string;
  operatingHoursSummary: string;
  dailyCapacityMax: number;
  dailyPoints: LabDailyRevenuePoint[];
  total7DayRolls: number;
  total7DayRevenueVnd: number;
  walletAvailableVnd: number;
  walletPendingEscrowVnd: number;
}
