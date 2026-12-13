import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { formatArchiveQcLabel, formatDateTimeVi } from "@/shared/utils/formatters";
import { CURATED_ARCHIVE_ROLLS } from "../data/curatedArchiveFallback";
import type {
  ArchiveAlbum,
  ArchiveFrame,
  ArchiveRoll,
  ConsumerAiFeedback,
  FrameDownloadLink,
  FrameExifNotes,
  RawScanDiagnosticResponse,
  SaveAlbumInput,
  TriggerScanDiagnosticInput,
  UpdateRollMetadataInput,
} from "../types";

type RawFramePayload = ArchiveFrame & {
  favorite?: boolean;
};

type RawRollPayload = Omit<ArchiveRoll, "frames"> & {
  frames?: RawFramePayload[] | null;
};

function normalizeFrame(raw: RawFramePayload): ArchiveFrame {
  return {
    id: raw.id,
    frameNumber: raw.frameNumber,
    webUrl: raw.webUrl ?? null,
    thumbUrl: raw.thumbUrl ?? null,
    widthPx: raw.widthPx ?? null,
    heightPx: raw.heightPx ?? null,
    sizeBytes: raw.sizeBytes ?? null,
    qcStatus: raw.qcStatus ?? null,
    exifMetadata: raw.exifMetadata ?? null,
    isFavorite: Boolean(raw.isFavorite ?? raw.favorite ?? false),
  };
}

function normalizeRoll(raw: RawRollPayload): ArchiveRoll {
  const frames = Array.isArray(raw.frames)
    ? raw.frames.map(normalizeFrame).sort((a, b) => a.frameNumber - b.frameNumber)
    : [];

  return {
    id: raw.id,
    albumId: raw.albumId ?? null,
    rollTitle: raw.rollTitle,
    cameraModel: raw.cameraModel ?? null,
    lensModel: raw.lensModel ?? null,
    shotIso: raw.shotIso ?? null,
    shotDate: raw.shotDate ?? null,
    processType: raw.processType ?? null,
    scanScannerModel: raw.scanScannerModel ?? null,
    contactSheetUrl: raw.contactSheetUrl ?? null,
    frameCount: raw.frameCount ?? frames.length,
    totalSizeBytes: raw.totalSizeBytes ?? null,
    rawExpiresAt: raw.rawExpiresAt ?? null,
    createdAt: raw.createdAt ?? null,
    frames,
    isDemo: raw.isDemo,
  };
}

function translateSharpnessQualitative(score?: number | null): string {
  if (score === null || score === undefined) {
    return "Độ nét ổn định trên tổng thể khung hình.";
  }
  if (score >= 85) {
    return "Độ nét rất tốt, chi tiết chủ thể được tái tạo sắc sảo.";
  }
  if (score >= 55) {
    return "Độ nét ở mức cân bằng, giữ được chi tiết tự nhiên của ống kính phim.";
  }
  return "Khung hình hơi mềm nét nhẹ, thường gặp khi tốc độ màn trập chậm hoặc lấy nét lệch nhẹ.";
}

function translateExposureQualitative(
  darkRatio?: number | null,
  brightRatio?: number | null,
  meanLum?: number | null
): string {
  if (darkRatio !== null && darkRatio !== undefined && darkRatio > 0.42) {
    return "Vùng tối chiếm tỷ lệ khá lớn, một số chi tiết trong bóng râm hơi chìm.";
  }
  if (brightRatio !== null && brightRatio !== undefined && brightRatio > 0.35) {
    return "Vùng sáng khá gắt, nên chú ý giữ chi tiết ở phần nền trời hoặc nguồn sáng mạnh.";
  }
  if (meanLum !== null && meanLum !== undefined && meanLum < 55) {
    return "Tổng thể khung ảnh thiên tối nhẹ theo không khí thiếu sáng.";
  }
  if (meanLum !== null && meanLum !== undefined && meanLum > 205) {
    return "Tổng thể khung ảnh sáng thoáng, vùng sáng mở rộng.";
  }
  return "Độ sáng cân bằng hài hòa giữa vùng sáng và vùng tối.";
}

function translateColorCastQualitative(colorCast?: number | null): string {
  if (colorCast === null || colorCast === undefined) {
    return "Sắc độ màu sắc tự nhiên theo đặc trưng dòng phim.";
  }
  if (colorCast <= 6) {
    return "Cân bằng màu hài hòa, tông da và bầu trời chuyển sắc tự nhiên.";
  }
  if (colorCast <= 14) {
    return "Có sắc thái ngả tông nhẹ tạo chất hoài cổ đặc trưng của phim.";
  }
  return "Ám màu nhẹ khá rõ, có thể chỉnh cân bằng trắng thêm nếu bạn thích màu trung tính.";
}

function translateSurfaceQualitative(dustCount?: number | null): string {
  if (dustCount === null || dustCount === undefined || dustCount <= 2) {
    return "Bề mặt phim sạch đẹp, không thấy bụi hay vết xước gây chú ý.";
  }
  if (dustCount <= 8) {
    return "Có vài đốm bụi nhỏ li ti rải rác, hoàn toàn bình thường với ảnh tráng thủ công.";
  }
  return "Có một số vết bụi hoặc xước nhẹ trên bề mặt phim sau quét.";
}

const ORIGIN_HINT_VI: Record<string, string> = {
  CAMERA_EXPOSURE: "Nguyên nhân nhiều khả năng đến từ cách đo sáng hoặc tốc độ màn trập trên máy ảnh.",
  CAMERA_MECHANICAL: "Nguyên nhân có thể liên quan tới cơ tốc màn trập hoặc độ kín sáng của thân máy.",
  PHOTOGRAPHER_SHOOTING_ERROR: "Nguyên nhân nhiều khả năng đến từ khâu đo sáng, lấy nét hoặc độ kín sáng trên thân máy khi chụp.",
  LAB_CHEMISTRY: "Gợi ý kiểm tra lại bước tráng hóa chất cùng phòng lab nếu tình trạng lặp lại trên nhiều khung.",
  LAB_SCANNER: "Nếu thấy vệt màu lạ trên nhiều tấm liền nhau, bạn có thể nhắn tiệm kiểm tra lại bước quét ảnh.",
  LAB_SCANNER_DEFECT: "Dấu hiệu bụi hoặc vệt sọc xuất hiện ở khâu quét phim; bạn có thể nhắn tiệm kiểm tra và quét lại khung hình này.",
  FILM_AGING: "Đặc trưng thường gặp khi dùng phim quá hạn hoặc bảo quản ở môi trường nóng ẩm.",
  USER_HANDLING: "Lưu ý bảo quản cuộn phim khô ráo và tránh chạm tay vào bề mặt phim.",
};

export function mapToConsumerAiFeedback(
  raw: RawScanDiagnosticResponse
): ConsumerAiFeedback {
  const cv = raw.stage1ClassicalCvMetrics;
  const vision = raw.stage2VisionDiagnostic;

  const summaryLabel = formatArchiveQcLabel(raw.updatedArchiveQcStatus);
  const sharpnessSummaryVi = translateSharpnessQualitative(cv?.laplacianSharpnessScore);
  const exposureSummaryVi = translateExposureQualitative(
    cv?.darkPixelRatio,
    cv?.brightPixelRatio,
    cv?.exposureMeanLuminance
  );
  const colorSummaryVi = translateColorCastQualitative(cv?.colorCastCieScore);
  const surfaceSummaryVi = translateSurfaceQualitative(cv?.dustScratchBlobCount);

  const visionCritiqueVi =
    vision?.visionCritiqueVi?.trim() ||
    "Khung hình đã được trợ lý xem xét tổng thể về độ nét, ánh sáng và sắc độ màu để giúp bạn chọn lọc ảnh đẹp nhất trong cuộn.";

  const recommendedActionVi =
    vision?.recommendedActionVi?.trim() ||
    "Bạn có thể giữ nguyên chất ảnh tự nhiên hoặc tải bản gốc độ phân giải cao để hậu kỳ nhẹ theo sở thích.";

  const originKey = vision?.defectAttribution?.trim().toUpperCase() || "";
  const originHintVi = ORIGIN_HINT_VI[originKey];

  const analyzedAtLabel = formatDateTimeVi(raw.analyzedAt);

  return {
    summaryLabel,
    sharpnessSummaryVi,
    exposureSummaryVi,
    colorSummaryVi,
    surfaceSummaryVi,
    visionCritiqueVi,
    recommendedActionVi,
    originHintVi: originHintVi || undefined,
    analyzedAtLabel: analyzedAtLabel || undefined,
  };
}

export const archiveApi = {
  async listAlbums(): Promise<ArchiveAlbum[]> {
    const res = await httpClient.get<ApiResponse<ArchiveAlbum[]> | ArchiveAlbum[]>(
      "/api/v1/archive/albums"
    );
    const data = unwrapApiData(res.data);
    return Array.isArray(data) ? data : [];
  },

  async createAlbum(input: SaveAlbumInput): Promise<ArchiveAlbum> {
    const res = await httpClient.post<ApiResponse<ArchiveAlbum> | ArchiveAlbum>(
      "/api/v1/archive/albums",
      input
    );
    return unwrapApiData(res.data);
  },

  async updateAlbum(albumId: string, input: SaveAlbumInput): Promise<ArchiveAlbum> {
    try {
      const res = await httpClient.put<ApiResponse<ArchiveAlbum> | ArchiveAlbum>(
        `/api/v1/archive/albums/${encodeURIComponent(albumId)}`,
        input
      );
      return unwrapApiData(res.data);
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      // TODO(backend-phase): Bỏ fallback khi DigitalArchiveController mở PUT /api/v1/archive/albums/{albumId}.
      if (status === 404 || status === 405 || status === 501) {
        return {
          id: albumId,
          title: input.title,
          description: input.description ?? null,
          visibility: input.visibility ?? "PRIVATE",
        };
      }
      throw error;
    }
  },

  async deleteAlbum(albumId: string): Promise<void> {
    await httpClient.delete(`/api/v1/archive/albums/${encodeURIComponent(albumId)}`);
  },

  async listRolls(): Promise<ArchiveRoll[]> {
    const res = await httpClient.get<ApiResponse<RawRollPayload[]> | RawRollPayload[]>(
      "/api/v1/archive/rolls"
    );
    const data = unwrapApiData(res.data);
    return Array.isArray(data) ? data.map(normalizeRoll) : [];
  },

  async getRollDetail(rollId: string): Promise<ArchiveRoll> {
    const demoMatch = CURATED_ARCHIVE_ROLLS.find((roll) => roll.id === rollId);
    if (demoMatch) {
      return demoMatch;
    }
    const res = await httpClient.get<ApiResponse<RawRollPayload> | RawRollPayload>(
      `/api/v1/archive/rolls/${encodeURIComponent(rollId)}`
    );
    return normalizeRoll(unwrapApiData(res.data));
  },

  async updateRollMetadata(
    rollId: string,
    input: UpdateRollMetadataInput
  ): Promise<ArchiveRoll> {
    const res = await httpClient.patch<ApiResponse<RawRollPayload> | RawRollPayload>(
      `/api/v1/archive/rolls/${encodeURIComponent(rollId)}/metadata`,
      input
    );
    return normalizeRoll(unwrapApiData(res.data));
  },

  async regenerateContactSheet(rollId: string): Promise<{ refreshed: boolean }> {
    await httpClient.post(
      `/api/v1/archive/rolls/${encodeURIComponent(rollId)}/contact-sheet`
    );
    return { refreshed: true };
  },

  async updateFrame(
    frameId: string,
    options: { isFavorite?: boolean; exifMetadata?: FrameExifNotes }
  ): Promise<ArchiveFrame> {
    const res = await httpClient.patch<ApiResponse<RawFramePayload> | RawFramePayload>(
      `/api/v1/archive/frames/${encodeURIComponent(frameId)}`,
      options.exifMetadata ?? undefined,
      {
        params:
          options.isFavorite !== undefined
            ? { isFavorite: options.isFavorite }
            : undefined,
      }
    );
    return normalizeFrame(unwrapApiData(res.data));
  },

  async getFrameDownloadUrl(frameId: string): Promise<string> {
    const res = await httpClient.get<
      ApiResponse<{ downloadUrl: string }> | { downloadUrl: string }
    >(`/api/v1/archive/frames/${encodeURIComponent(frameId)}/download-url`);
    const data = unwrapApiData(res.data);
    return data.downloadUrl;
  },

  async getRollDownloadLinks(rollId: string): Promise<FrameDownloadLink[]> {
    const res = await httpClient.get<
      ApiResponse<FrameDownloadLink[]> | FrameDownloadLink[]
    >(`/api/v1/archive/rolls/${encodeURIComponent(rollId)}/download-links`);
    const data = unwrapApiData(res.data);
    return Array.isArray(data) ? data : [];
  },

  async diagnoseFrameQuality(
    frameId: string,
    input?: TriggerScanDiagnosticInput
  ): Promise<ConsumerAiFeedback> {
    const res = await httpClient.post<
      ApiResponse<RawScanDiagnosticResponse> | RawScanDiagnosticResponse
    >(`/api/v1/ai/scan-diagnostics/${encodeURIComponent(frameId)}`, {
      runVisionLlmStage2: true,
      ...input,
    });
    const raw = unwrapApiData(res.data);
    return mapToConsumerAiFeedback(raw);
  },
};
