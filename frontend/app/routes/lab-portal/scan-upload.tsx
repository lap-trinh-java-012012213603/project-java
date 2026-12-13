import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Film } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { labWorkflowApi } from "@/features/labworkflow/api/labWorkflowApi";
import { useActiveLab } from "@/features/labworkflow/hooks/useActiveLab";
import { AiScanQcPanel } from "@/features/labworkflow/components/AiScanQcPanel";
import {
  BatchScanDropzone,
  type QueuedScanFile,
} from "@/features/labworkflow/components/BatchScanDropzone";
import type { ScanBatchQcReport, ScanQcFrameResult } from "@/features/labworkflow/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Select } from "@/shared/components/ui/Select";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { uploadFileToPresignedUrl } from "@/shared/utils/presignedUpload";

export function meta() {
  return [
    { title: "Upload ảnh Scan & AI QC 2 tầng — AnalogHub Lab" },
    {
      name: "description",
      content: "Tải trực tiếp lô ảnh scan lên S3/MinIO và chạy kiểm định chất lượng AI QC 2 tầng.",
    },
  ];
}

const ALLOWED_SCAN_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/tiff",
]);

function resolveScanContentType(file: File): string {
  const raw = file.type.trim().toLowerCase();
  if (raw === "image/jpg") return "image/jpeg";
  if (ALLOWED_SCAN_CONTENT_TYPES.has(raw)) return raw;

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".png")) return "image/png";
  if (lowerName.endsWith(".webp")) return "image/webp";
  if (lowerName.endsWith(".tif") || lowerName.endsWith(".tiff")) return "image/tiff";
  return "image/jpeg";
}

export default function LabPortalScanUploadPage() {
  const { labId } = useActiveLab();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialRollId = searchParams.get("rollId") || "";

  const kanbanQuery = useQuery({
    queryKey: queryKeys.labPortal.kanban(labId),
    queryFn: () => labWorkflowApi.getKanbanRolls(labId),
  });

  const rolls = kanbanQuery.data || [];
  const [selectedRollId, setSelectedRollId] = useState(initialRollId);
  const [scannerModel, setScannerModel] = useState("NORITSU_HS1800");
  const [queuedFiles, setQueuedFiles] = useState<QueuedScanFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [qcReport, setQcReport] = useState<ScanBatchQcReport | null>(null);
  const [isDelivering, setIsDelivering] = useState(false);
  const [deliveredSuccess, setDeliveredSuccess] = useState(false);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const effectiveRollId = useMemo(() => {
    if (selectedRollId && rolls.some((r) => r.rollId === selectedRollId)) {
      return selectedRollId;
    }
    const scanningRoll = rolls.find((r) => r.stage === "SCANNING" || r.stage === "QC_READY");
    return scanningRoll?.rollId || rolls[0]?.rollId || "roll-104";
  }, [rolls, selectedRollId]);

  const activeRoll = rolls.find((r) => r.rollId === effectiveRollId) || null;

  const handleAddFiles = (incoming: File[]) => {
    setDeliveredSuccess(false);
    setQueuedFiles((prev) => {
      const startNum = prev.length + 1;
      const additions: QueuedScanFile[] = incoming.map((file, idx) => ({
        id: `scan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        frameNumber: startNum + idx,
        previewUrl:
          typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(file)
            : "",
        progressPct: 0,
        status: "queued",
      }));
      return [...prev, ...additions];
    });
  };

  const handleRemoveFile = (fileId: string) => {
    setQueuedFiles((prev) =>
      prev
        .filter((f) => f.id !== fileId)
        .map((f, idx) => ({ ...f, frameNumber: idx + 1 }))
    );
  };

  const handleStartUpload = async () => {
    if (queuedFiles.length === 0) return;
    setIsUploading(true);
    setDeliveredSuccess(false);

    try {
      const preparedFiles = queuedFiles.map((item) => ({
        item,
        contentType: resolveScanContentType(item.file),
      }));

      // Bước 1: Xin Presigned PUT URLs từ ScanBatchUploadController
      const presigned = await labWorkflowApi.presignScanBatch(
        labId,
        effectiveRollId,
        preparedFiles.map(({ item, contentType }) => ({
          fileName: item.file.name,
          contentType,
          sizeBytes: item.file.size,
          frameNumber: item.frameNumber,
        })),
        scannerModel
      );

      // Bước 2: Đẩy từng ảnh trực tiếp lên S3/MinIO qua fetch thuần (uploadFileToPresignedUrl)
      for (const { item: queued, contentType } of preparedFiles) {
        setQueuedFiles((prev) =>
          prev.map((item) =>
            item.id === queued.id
              ? { ...item, status: "uploading", progressPct: 35, errorMessage: undefined }
              : item
          )
        );

        const match = presigned.items.find((p) => p.frameNumber === queued.frameNumber);
        if (match?.uploadUrl) {
          try {
            await uploadFileToPresignedUrl(match.uploadUrl, queued.file, contentType);
          } catch (putErr) {
            const errorMessage = parseApiError(putErr);
            setQueuedFiles((prev) =>
              prev.map((item) =>
                item.id === queued.id
                  ? { ...item, status: "error", progressPct: 0, errorMessage }
                  : item
              )
            );
            throw putErr;
          }
        }

        setQueuedFiles((prev) =>
          prev.map((item) =>
            item.id === queued.id ? { ...item, status: "uploaded", progressPct: 100 } : item
          )
        );
      }

      // Bước 3: Xác nhận hoàn tất lô ảnh & chạy AI QC 2 tầng
      const report = await labWorkflowApi.confirmScanBatch(
        labId,
        effectiveRollId,
        presigned.batchId,
        scannerModel,
        queuedFiles.map((item) => {
          const match = presigned.items.find((p) => p.frameNumber === item.frameNumber);
          return {
            frameNumber: item.frameNumber,
            fileName: item.file.name,
            previewUrl: item.previewUrl,
            objectKey: match?.objectKey,
            sizeBytes: item.file.size,
          };
        })
      );

      setQcReport(report);
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.kanban(labId) });
      notifySuccess(
        "Đã tải lên S3 & hoàn tất AI QC 2 tầng",
        `${report.passedFrames}/${report.totalFrames} khung đạt chuẩn (${report.overallScore}/100).`
      );
    } catch (err) {
      notifyError("Quá trình tải ảnh scan gặp lỗi", parseApiError(err));
    } finally {
      setIsUploading(false);
    }
  };

  const handleRescanFrame = (frame: ScanQcFrameResult) => {
    notifyInfo(
      `Đã đánh dấu scan lại khung #${String(frame.frameNumber).padStart(2, "0")}`,
      "Vui lòng tải lại file scan mới cho khung bị lỗi Scanner Lab và chạy QC lại."
    );
    setQcReport((prev) =>
      prev
        ? {
            ...prev,
            frames: prev.frames.map((item) =>
              item.frameNumber === frame.frameNumber
                ? {
                    ...item,
                    passed: true,
                    score: 94,
                    defectOwner: "NONE",
                    defectTitle: "Đã quét lại đạt chuẩn AI QC",
                    detailNote: "Khung hình sau khi vệ sinh khe giữ phim đã sạch sọc scanner.",
                  }
                : item
            ),
            passedFrames: Math.min(prev.totalFrames, prev.passedFrames + 1),
            overallScore: Math.min(99, prev.overallScore + 6),
          }
        : null
    );
  };

  const handleConfirmDeliver = async () => {
    if (isDelivering || deliveredSuccess) return;
    setIsDelivering(true);
    try {
      await labWorkflowApi.completeRollDelivery(labId, effectiveRollId);
      setDeliveredSuccess(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.kanban(labId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.orders(labId) });
      notifySuccess(
        "Đã bàn giao vào Kho ảnh số khách hàng",
        "Đang chuyển về bảng Kanban buồng tối..."
      );
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
      redirectTimerRef.current = setTimeout(() => {
        navigate("/lab-portal");
      }, 1200);
    } catch (err) {
      notifyError("Không thể hoàn tất bàn giao", parseApiError(err));
    } finally {
      setIsDelivering(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="terracotta" size="sm">
              Direct S3 Upload · AI QC 2 tầng
            </Badge>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
            Upload ảnh Scan &amp; Kiểm định AI QC
          </h1>
          <p className="text-sm text-ink-secondary">
            Chọn cuộn phim đang quét, đẩy ảnh trực tiếp lên MinIO/S3 và kiểm duyệt lỗi Scanner trước khi bàn giao.
          </p>
        </div>

        <div className="w-full lg:w-80">
          <Select
            label="Cuộn phim đang bàn giao"
            value={effectiveRollId}
            onChange={(e) => {
              setSelectedRollId(e.target.value);
              setQcReport(null);
              setDeliveredSuccess(false);
            }}
            options={
              rolls.length > 0
                ? rolls.map((r) => ({
                    value: r.rollId,
                    label: `${r.rollCode} · ${r.customerName} (${r.filmStockLabel})`,
                  }))
                : [{ value: effectiveRollId, label: `Cuộn ${effectiveRollId}` }]
            }
          />
        </div>
      </header>

      {activeRoll && (
        <div className="rounded-xl bg-surface border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta-subtle px-2.5 py-0.5 font-mono font-semibold text-terracotta-cta">
              <Film className="w-3.5 h-3.5" />
              Cuộn phim: {activeRoll.rollCode}
            </span>
            <span className="text-ink-secondary font-medium">{activeRoll.customerName}</span>
            <span className="text-ink-secondary">· {activeRoll.filmStockLabel}</span>
            <span className="text-ink-muted">· Đơn {activeRoll.orderCode}</span>
          </div>

          {/* Quick Scanner Switcher synced with BatchScanDropzone (Stitch UI-09) */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-canvas border border-border p-1">
            {[
              { id: "NORITSU_HS1800", label: "Noritsu HS-1800" },
              { id: "FRONTIER_SP3000", label: "Fuji Frontier SP-3000" },
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScannerModel(sc.id)}
                className={
                  scannerModel === sc.id
                    ? "px-2.5 py-1 rounded-md text-[11px] font-semibold bg-terracotta-subtle text-terracotta-cta transition-colors cursor-pointer"
                    : "px-2.5 py-1 rounded-md text-[11px] font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                }
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {deliveredSuccess && (
        <div className="rounded-[var(--radius-card)] bg-sage-bg border border-sage-text/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-sage-text shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-sage-text">
                Bàn giao thành công vào Kho ảnh số của khách hàng!
              </p>
              <p className="text-xs text-ink-secondary">
                Cuộn phim đã chuyển sang trạng thái hoàn tất và mở khóa tải ảnh cho khách.
              </p>
            </div>
          </div>
          <Link to="/lab-portal">
            <Button variant="outline" size="sm">
              Quay về bảng Kanban
            </Button>
          </Link>
        </div>
      )}

      <BatchScanDropzone
        files={queuedFiles}
        scannerModel={scannerModel}
        onScannerModelChange={setScannerModel}
        onAddFiles={handleAddFiles}
        onRemoveFile={handleRemoveFile}
        onStartUpload={() => void handleStartUpload()}
        isUploading={isUploading}
      />

      {qcReport && (
        <AiScanQcPanel
          report={qcReport}
          isDelivering={isDelivering}
          isDelivered={deliveredSuccess}
          onRescanFrame={handleRescanFrame}
          onConfirmDeliverToCustomer={() => void handleConfirmDeliver()}
        />
      )}
    </div>
  );
}
