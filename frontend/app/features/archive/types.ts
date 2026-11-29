export interface ArchiveAlbum {
  id: string;
  title: string;
  description?: string | null;
  visibility?: string | null;
  createdAt?: string | null;
  isDemo?: boolean;
}

export interface SaveAlbumInput {
  title: string;
  description?: string;
  visibility?: "PRIVATE" | "PUBLIC";
}

export interface FrameExifNotes {
  aperture?: string;
  shutterSpeed?: string;
  locationNote?: string;
  personalNote?: string;
  [key: string]: unknown;
}

export interface ArchiveFrame {
  id: string;
  frameNumber: number;
  webUrl?: string | null;
  thumbUrl?: string | null;
  widthPx?: number | null;
  heightPx?: number | null;
  sizeBytes?: number | null;
  qcStatus?: string | null;
  exifMetadata?: FrameExifNotes | null;
  isFavorite: boolean;
}

export interface ArchiveRoll {
  id: string;
  albumId?: string | null;
  rollTitle: string;
  cameraModel?: string | null;
  lensModel?: string | null;
  shotIso?: number | null;
  shotDate?: string | null;
  processType?: string | null;
  scanScannerModel?: string | null;
  contactSheetUrl?: string | null;
  frameCount: number;
  totalSizeBytes?: number | null;
  rawExpiresAt?: string | null;
  createdAt?: string | null;
  frames: ArchiveFrame[];
  isDemo?: boolean;
}

export interface UpdateRollMetadataInput {
  albumId?: string | null;
  rollTitle?: string;
  cameraModel?: string;
  lensModel?: string;
  shotIso?: number | null;
  shotDate?: string | null;
  scanScannerModel?: string;
}

export interface FrameDownloadLink {
  frameNumber: number;
  fileName: string;
  downloadUrl: string;
}

export interface TriggerScanDiagnosticInput {
  runVisionLlmStage2?: boolean;
  forceReanalyze?: boolean;
  userSymptomNote?: string;
}

export interface RawStage1ClassicalCvMetrics {
  laplacianSharpnessScore?: number | null;
  exposureMeanLuminance?: number | null;
  darkPixelRatio?: number | null;
  brightPixelRatio?: number | null;
  dustScratchBlobCount?: number | null;
  colorCastCieScore?: number | null;
  stage1ExecutionTimeMs?: number | null;
}

export interface RawStage2VisionDiagnostic {
  executed?: boolean;
  visionModelUsed?: string | null;
  detectedDefect?: string | null;
  defectAttribution?: string | null;
  attributionConfidence?: number | null;
  visionCritiqueVi?: string | null;
  recommendedActionVi?: string | null;
}

export interface RawScanDiagnosticResponse {
  reportId?: string | null;
  archiveFrameId?: string | null;
  archiveRollId?: string | null;
  frameNumber?: number | null;
  labId?: string | null;
  stage1ClassicalCvMetrics?: RawStage1ClassicalCvMetrics | null;
  stage2VisionDiagnostic?: RawStage2VisionDiagnostic | null;
  overallQualityScore?: number | null;
  updatedArchiveQcStatus?: string | null;
  analyzedAt?: string | null;
}

export interface ConsumerAiFeedback {
  summaryLabel: string;
  sharpnessSummaryVi: string;
  exposureSummaryVi: string;
  colorSummaryVi: string;
  surfaceSummaryVi: string;
  visionCritiqueVi: string;
  recommendedActionVi: string;
  originHintVi?: string;
  analyzedAtLabel?: string;
}
